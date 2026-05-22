# RAGFlow Integration Plan

## RALPLAN-DR Summary

### Principles
1. **Follow existing patterns** — mirror the existing KnowledgeInjector / FileChunks / KnowledgeBase service patterns to minimize architectural divergence
2. **Server-side API proxy** — keep RAGFlow token server-side only; frontend never contacts RAGFlow directly
3. **Incremental delivery** — backend first (service + TRPC), then frontend (Plus menu + state), then pipeline (injector + citation UI)
4. **Fail-safe over fail-silent** — when RAGFlow is selected but unreachable, block sending with a clear error
5. **Reuse existing types and UI** — leverage `ChatFileChunk`, `FileChunks`, `GroundingSearch` patterns rather than inventing new ones

### Decision Drivers
1. **Injection point in message pipeline** — where to call RAGFlow search and inject results into the system prompt
2. **State management for selected datasets** — how to persist RAGFlow dataset selections per conversation
3. **Citation UI** — how to render retrieved chunks and inline [1]/[2] markers in assistant messages

### Viable Options

#### Option A: Dedicated RAGFlowInjector + New Store Slice (Recommended)
- **Pros**: Clean separation from existing knowledge base feature; independent lifecycle; mirrors KnowledgeInjector pattern exactly
- **Cons**: Slightly more code than extending existing injector; new store slice adds surface area
- **Risk**: Low — follows proven patterns, no coupling to existing KB

#### Option B: Extend Existing KnowledgeInjector
- **Pros**: Less new code; reuses existing knowledge injection path; `KnowledgeInjector` already handles heterogeneous sources (`FileContent[]` + `KnowledgeBaseInfo[]`); single injector avoids ordering issues between two `BaseFirstUserContentProvider` subclasses; enables unified token budget coordination across all knowledge sources
- **Cons**: Couples RAGFlow to the internal knowledge base feature; existing KB uses DB-based vector search, RAGFlow uses external REST — different *data source* models (not different *injection* responsibilities); if more external sources are added later (Notion, Confluence), each getting its own injector creates an N×M combinatorial problem
- **Invalidation**: Rejected because RAGFlow's retrieval model (external REST, different chunk format, different auth) is fundamentally different from the internal vector search. However, the SRP argument is about data source differences, not injection responsibility. The injection behavior is identical. A future consolidation path is preserved (see Synthesis below).

**Decision: Option A** — dedicated RAGFlowInjector with new store slice.

**Synthesis path (future)**: If more external knowledge sources are added, extract a unified `KnowledgeConfig` interface with optional fields for each source. `KnowledgeInjector` could absorb RAGFlow later without breaking the `MessagesEngine` API.

---

## ADR (Architecture Decision Record)

**Decision**: Create a dedicated RAGFlow integration layer (service, TRPC router, store slice, context-engine injector, citation UI) that parallels the existing knowledge base feature without coupling to it.

**Drivers**:
- RAGFlow uses external REST API (Bearer token auth) vs internal DB vector search
- RAGFlow chunk format differs from internal `ChatFileChunk` (different fields, similarity scale)
- Separate lifecycle: RAGFlow datasets are listed from external server, not from DB

**Alternatives considered**:
1. Extend `KnowledgeInjector` — rejected: different retrieval models, SRP violation
2. Client-side direct RAGFlow calls — rejected: exposes API token, violates same-server constraint
3. RAGFlow SDK — rejected: no official SDK, raw REST is simpler and matches ragchat reference

**Why chosen**: Option A provides clean separation, follows existing patterns (KlavisService, KnowledgeInjector, FileChunks), and allows independent evolution.

**Consequences**:
- 10+ new files across 4 packages
- New env vars (`RAGFLOW_API_URL`, `RAGFLOW_API_TOKEN`)
- New TRPC router (`ragflow`)
- New context-engine provider (`RAGFlowInjector`)

**Follow-ups**:
- Phase 2: User-level RAGFlow configuration (multi-instance support)
- Phase 3: RAGFlow document management within LobeHub (if needed)

---

## Requirements Summary

Integrate RAGFlow knowledge base retrieval into LobeHub's chat input "+" menu. Users select RAGFlow datasets from a submenu; each outgoing message triggers dynamic retrieval; chunks are injected into the system prompt and displayed as collapsible citation cards with inline [1]/[2] markers.

## Acceptance Criteria

- [ ] **AC-1**: "RAGFlow" submenu appears in "+" menu below Upload and Knowledge Base items
- [ ] **AC-2**: Opening RAGFlow submenu fetches and displays all datasets (name + document count) with loading state
- [ ] **AC-3**: Users can check/uncheck multiple datasets; selection persists in conversation context
- [ ] **AC-4**: Chat input area shows selected RAGFlow dataset names/count when activated
- [ ] **AC-5**: Each outgoing message triggers `POST /api/v1/datasets/search` with message content as query
- [ ] **AC-6**: Retrieved chunks injected into system prompt as numbered references with source names
- [ ] **AC-7**: LLM responses display [1], [2] citation markers corresponding to reference cards
- [ ] **AC-8**: Retrieved chunks shown as collapsible citation cards (chunk excerpt + doc name + similarity)
- [ ] **AC-9**: When RAGFlow is unreachable and datasets are selected, sending is blocked with error notification
- [ ] **AC-10**: `RAGFLOW_API_URL` and `RAGFLOW_API_TOKEN` configured via env vars

## Implementation Steps

### Phase 1: Backend Infrastructure

#### Step 1.1: Environment Configuration
**Files**: `src/config/ragflow.ts`, `src/server/globalConfig/index.ts`

Create `src/config/ragflow.ts` following `src/config/klavis.ts` pattern:
```typescript
import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

export const getRagFlowConfig = () => {
  return createEnv({
    client: {},
    runtimeEnv: {
      RAGFLOW_API_URL: process.env.RAGFLOW_API_URL,
      RAGFLOW_API_TOKEN: process.env.RAGFLOW_API_TOKEN,
    },
    server: {
      RAGFLOW_API_URL: z.string().url().optional(),
      RAGFLOW_API_TOKEN: z.string().optional(),
    },
  });
};
export const ragFlowEnv = getRagFlowConfig();
```

Register in `src/server/globalConfig/index.ts`:
- Import `ragFlowEnv`
- Add `ragFlow: { apiUrl: string | undefined, enabled: boolean }` to `GlobalServerConfig`
- `enabled` = both URL and token are present

#### Step 1.2: RAGFlow Client (HTTP layer)
**Files**: `src/server/services/ragflow/client.ts`

Raw REST client following ragchat reference:
- `listDatasets()`: `GET /api/v1/datasets?page=1&page_size=1000`
- `searchDatasets(params)`: `POST /api/v1/datasets/search`
- Bearer token auth via `Authorization` header
- Timeout: 10s (configurable)
- Error handling: return `{ success, data?, error? }` shape (KlavisService pattern)
- Types: `RAGFlowDataset`, `RAGFlowChunk`, `RAGFlowSearchParams`, `RAGFlowResponse<T>`

#### Step 1.3: RAGFlow Service
**Files**: `src/server/services/ragflow/index.ts`, `src/server/services/ragflow/index.test.ts`

`RagFlowService` class following KlavisService pattern:
- Constructor: `{ userId }` (no DB needed — RAGFlow is stateless from LobeHub's perspective)
- `getDatasets()`: calls client, maps to `RAGFlowDataset[]`
- `search(params)`: calls client, maps to `RAGFlowSearchResult[]`
- `isEnabled()`: checks `ragFlowEnv` config
- Graceful degradation: return error objects, never throw

#### Step 1.4: TRPC Router
**Files**: `src/server/routers/lambda/ragflow.ts`, `src/server/routers/lambda/_app.ts`

New TRPC router following `knowledgeBase.ts` pattern:
- `listDatasets`: `authedProcedure` → calls `RagFlowService.getDatasets()`
- `search`: `authedProcedure` with input `{ datasetIds: string[], question: string, topK?: number, similarityThreshold?: number }` → calls `RagFlowService.search()`

Register in `_app.ts`:
- Import and add `ragflow: ragFlowRouter` to the merged router

### Phase 2: Frontend State & UI

#### Step 2.1: Frontend Service
**Files**: `src/services/ragflow.ts`

Thin wrapper following `src/services/knowledgeBase.ts`:
```typescript
class RagFlowService {
  listDatasets = () => lambdaClient.ragflow.listDatasets.query();
  search = (params) => lambdaClient.ragflow.search.mutate(params);
}
export const ragFlowService = new RagFlowService();
```

#### Step 2.2: Zustand Store (Split: Global + Per-Conversation)
**Files**: `src/store/chat/slices/ragflow/index.ts` (per-conversation slice), `src/store/ragflow/index.ts` (new global store)

**Global store** (`src/store/ragflow/`) — dataset catalog, shared across conversations:
```typescript
interface RagFlowGlobalState {
  ragFlowDatasets: RAGFlowDataset[];    // available datasets from API
  ragFlowLoading: boolean;              // datasets fetch loading state
  ragFlowError: string | null;          // last error message
}
```
Actions:
- `fetchRagFlowDatasets()`: SWR fetch via `useClientDataSWR`, cached globally
- `isRagFlowEnabled`: derived — `ragFlowDatasets.length > 0`

**Chat store slice** (`src/store/chat/slices/ragflow/`) — per-conversation state:
```typescript
interface RagFlowChatState {
  ragFlowSelectedIds: string[];               // currently selected dataset IDs
  ragFlowSearchResults: RAGFlowSearchResult[]; // last search results (for citation display)
}
```
Actions:
- `toggleRagFlowDataset(id)`: add/remove from selection
- `clearRagFlowSelection()`: deselect all
- `searchRagFlow(question)`: call search API, store results
- `isRagFlowActive`: derived — `ragFlowSelectedIds.length > 0`

> **Design note**: RAGFlow datasets are selected per-conversation because they represent ad-hoc retrieval context, similar to how web search is toggled per-conversation. This differs from the existing KB feature which is configured per-agent as a static knowledge source.

#### Step 2.3: Plus Menu RAGFlow Submenu
**Files**: `src/features/ChatInput/ActionBar/Plus/RAGFlow/index.tsx` (new), `src/features/ChatInput/ActionBar/Plus/RAGFlow/useRAGFlowControls.tsx` (new)

`useRAGFlowControls()` hook following `useKnowledgeControls()` pattern:
- Returns `{ items, footer, enabledCount }`
- `items`: checkbox items for each dataset (name + doc count)
- `footer`: "X datasets selected" summary
- `enabledCount`: number of selected datasets

Register in `Plus/index.tsx`:
- Add RAGFlow section to `items` useMemo, positioned after `knowledgeSectionItems`:
  ```typescript
  return [...uploadItems, ...knowledgeSectionItems, ...ragFlowSectionItems, ...capabilityItems];
  ```
- Section: divider + `ragflow` submenu with `Database` icon
- Only show when `ragFlowEnv.enabled` (check via globalConfig)

#### Step 2.4: Activation Indicator (Desktop + Mobile)
**Files**: `src/features/ChatInput/Desktop/index.tsx` (extend), `src/features/ChatInput/Mobile/index.tsx` (extend)

When `isRagFlowActive`:
- **Desktop**: Show a tag/chip in the chat input area showing "RAGFlow: X datasets selected" with dataset names on hover
- **Mobile**: Show a small badge/chip in the SendArea or a toast on selection (mobile has no ContextContainer equivalent)
- Follow existing patterns for displaying active context

#### Step 2.5: i18n
**Files**: `src/locales/default/chat.ts`, `locales/zh-CN/chat.json`, `locales/en-US/chat.json`

Add new keys:
```typescript
ragflow: {
  title: 'RAGFlow',
  datasetsSelected: '{{count}} datasets selected',
  notConfigured: 'RAGFlow not configured',
  references: 'RAGFlow References ({{count}})',
  similarity: 'Similarity',
  error: {
    unreachable: 'RAGFlow server is unreachable. Message sending blocked.',
    searchFailed: 'RAGFlow search failed. Please try again.',
    retry: 'Retry',
  },
}
```

### Phase 3: Message Pipeline Integration

#### Step 3.1: RAGFlow Search in contextEngineering
**Files**: `src/services/chat/mecha/contextEngineering.ts`

Before `MessagesEngine` instantiation (around line 300):
1. Read `ragFlowSelectedIds` from chat store
2. If active, extract last user message text content (text parts only for multimodal messages)
3. Call `ragFlowService.search({ datasetIds, question: textContent })`
4. **Error handling** — throw typed error for caller to catch:
   ```typescript
   if (ragFlowSelectedIds.length > 0 && ragFlowSearchFailed) {
     throw new RAGFlowSearchError('RAGFlow unreachable', { cause: error });
   }
   ```
5. **Retry policy**: 1 retry with 2s backoff on transient errors (timeout, 5xx). No retry on 4xx (auth, not found).
6. Pass results to `MessagesEngine` as `ragFlow: { results, citationOffset }`

**Caller error handling** in `streamingExecutor.ts`:
```typescript
try {
  const messages = await contextEngineering({...});
} catch (error) {
  if (error instanceof RAGFlowSearchError) {
    message.error(t('ragflow.error.unreachable'));
    return; // Block sending — do NOT create assistant message
  }
  throw error;
}
```

#### Step 3.2: RAGFlowInjector (Context Engine Provider)
**Files**: `packages/context-engine/src/providers/RAGFlowInjector.ts` (new)

Extend `BaseFirstUserContentProvider` (same as `KnowledgeInjector`):
```typescript
class RAGFlowInjector extends BaseFirstUserContentProvider {
  readonly name = 'RAGFlowInjector';
  protected buildContent(context: PipelineContext): string | null {
    const results = this.config.ragFlowResults || [];
    if (!results.length) return null;
    // Format as numbered references:
    // [1] chunk content (source: doc name)
    // [2] chunk content (source: doc name)
    return formatRAGFlowPrompt(results);
  }
}
```

Register in `MessagesEngine.ts`:
- Add to providers list
- Add `ragFlow?: { results: RAGFlowSearchResult[] }` to `MessagesEngineParams`

#### Step 3.3: Prompt Formatting
**Files**: `packages/prompts/src/prompts/files/ragflow.ts` (new)

Format retrieved chunks for system prompt injection.

**Citation index coordination**: When web search is also active, RAGFlow chunks start numbering at `webSearchCitations.length + 1` to prevent `[1]`, `[2]` collision. The `formatRAGFlowPrompt()` function accepts an `offset` parameter:

```typescript
export function formatRAGFlowPrompt(results: RAGFlowSearchResult[], offset = 0): string
```

If offset > 0, the prompt instruction tells the LLM to use `[offset+1]`, `[offset+2]`, etc.

Format:
```
<ragflow_references>
<instruction>
The following reference materials were retrieved from the user's selected knowledge bases.
Use them to answer the user's question. Cite sources using [{offset+1}], [{offset+2}], etc.
If the references don't contain relevant information, say so clearly.
</instruction>
[{offset+1}] {chunk content}
(Source: {document name}, Similarity: {score})

[{offset+2}] {chunk content}
(Source: {document name}, Similarity: {score})
</ragflow_references>
```

#### Step 3.4: Store Search Results on Message
**Files**: `src/store/chat/slices/aiChat/actions/streamingExecutor.ts` (or equivalent), `packages/types/src/message/ui/chat.ts`

**Decision: Dedicated field** on `UIChatMessage` (not `metadata`). This mirrors the `chunksList` and `search` patterns which are first-class fields:

Add to `UIChatMessage` in `packages/types/src/message/ui/chat.ts`:
```typescript
ragFlowChunks?: RAGFlowChunk[];  // RAGFlow retrieval results for citation rendering
```

Add `RAGFlowChunk` type in `packages/types/src/message/ui/rag.ts`:
```typescript
interface RAGFlowChunk {
  chunkId: string;
  content: string;
  docId: string;
  docName: string;
  similarity: number;
}
```

**Streaming lifecycle**:
- RAGFlow search completes **before** LLM streaming starts (synchronous in `contextEngineering`)
- `ragFlowChunks` is attached to the assistant message **at creation time** (before streaming begins)
- Citation cards render immediately alongside the streaming response
- Inline `[1]` markers appear as the LLM generates them during streaming

### Phase 4: Citation UI

#### Step 4.1: RAGFlow Citation Cards
**Files**: `src/features/Conversation/Messages/components/RAGFlowChunks/index.tsx` (new)

Follow `FileChunks` pattern (`src/features/Conversation/Messages/components/FileChunks/index.tsx`):
- Collapsible block with `Database` icon header
- Shows "RAGFlow References (N)" label
- Each card: chunk content excerpt (max 3 lines) + document name + similarity percentage
- Expand/collapse via `ChevronDown`/`ChevronRight`

#### Step 4.2: Render in MessageContent
**Files**: `src/features/Conversation/Messages/Assistant/components/MessageContent.tsx`

Add RAGFlow citation block after existing `FileChunks` (around line 80):
```typescript
{message.ragFlowChunks && message.ragFlowChunks.length > 0 && (
  <RAGFlowChunks chunks={message.ragFlowChunks} />
)}
```

#### Step 4.3: Inline Citation Markers
**Files**: `src/features/Conversation/Messages/useChatMarkdown.tsx` (extend)

The existing `<Markdown>` component from `@lobehub/ui` already supports `citations` and `showFootnotes` props. RAGFlow citations are merged with web search citations using offset indexing:

- Map `ragFlowChunks` to `CitationItem[]` format, with indices starting at `webSearchCitations.length + 1`
- Merge: `[...webSearchCitations, ...ragFlowCitations]`
- Pass merged array to `<Markdown citations={mergedCitations}>`
- Markdown `[1]`, `[2]` in LLM response render as clickable footnotes pointing to the correct reference card

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| RAGFlow API slow/timeout | Message sending blocked | 10s timeout + clear error message + unblock option |
| RAGFlow returns too many chunks | System prompt overflow | Cap at `top_k=10`, truncate chunk content to 500 chars each |
| RAGFlow server config missing | Feature invisible to user | Show "RAGFlow not configured" tooltip on menu hover |
| Chunk content too large for system prompt | Token limit exceeded | Total chunk budget: 5000 chars max across all chunks |
| RAGFlow API response format changes | Parsing errors | Defensive parsing with optional fields, graceful degradation |

## Verification Steps

1. **Unit tests**: `src/server/services/ragflow/index.test.ts` — mock fetch, test listDatasets + search + error handling
2. **TRPC router test**: verify `listDatasets` and `search` procedures with mocked service
3. **Integration test**: manually start RAGFlow locally, configure env vars, verify end-to-end flow:
   - Open chat → click "+" → see RAGFlow submenu → select datasets → send message → see citation cards
4. **Error test**: stop RAGFlow server → try to send with datasets selected → verify send is blocked with error
5. **Type check**: `bun run type-check` passes
6. **Lint**: `bun run lint` passes

## File Change Summary

| File | Action | Package |
|------|--------|---------|
| `src/config/ragflow.ts` | Create | Root |
| `src/server/globalConfig/index.ts` | Modify | Root |
| `src/server/services/ragflow/client.ts` | Create | Root |
| `src/server/services/ragflow/index.ts` | Create | Root |
| `src/server/services/ragflow/index.test.ts` | Create | Root |
| `src/server/routers/lambda/ragflow.ts` | Create | Root |
| `src/server/routers/lambda/_app.ts` | Modify | Root |
| `src/services/ragflow.ts` | Create | Root |
| `src/store/ragflow/index.ts` | Create | Root |
| `src/store/chat/slices/ragflow/index.ts` | Create | Root |
| `src/features/ChatInput/ActionBar/Plus/RAGFlow/index.tsx` | Create | Root |
| `src/features/ChatInput/ActionBar/Plus/RAGFlow/useRAGFlowControls.tsx` | Create | Root |
| `src/features/ChatInput/ActionBar/Plus/index.tsx` | Modify | Root |
| `src/features/ChatInput/Desktop/index.tsx` | Modify | Root |
| `src/features/ChatInput/Mobile/index.tsx` | Modify | Root |
| `src/locales/default/chat.ts` | Modify | Root |
| `locales/zh-CN/chat.json` | Modify | Root |
| `locales/en-US/chat.json` | Modify | Root |
| `packages/context-engine/src/providers/RAGFlowInjector.ts` | Create | context-engine |
| `packages/context-engine/src/engine/messages/MessagesEngine.ts` | Modify | context-engine |
| `packages/context-engine/src/engine/messages/types.ts` | Modify | context-engine |
| `packages/prompts/src/prompts/files/ragflow.ts` | Create | prompts |
| `packages/types/src/message/ui/chat.ts` | Modify | types |
| `packages/types/src/message/ui/rag.ts` | Modify | types |
| `src/services/chat/mecha/contextEngineering.ts` | Modify | Root |
| `src/store/chat/slices/aiChat/actions/streamingExecutor.ts` | Modify | Root |
| `src/features/Conversation/Messages/components/RAGFlowChunks/index.tsx` | Create | Root |
| `src/features/Conversation/Messages/Assistant/components/MessageContent.tsx` | Modify | Root |
| `src/features/Conversation/Messages/useChatMarkdown.tsx` | Modify | Root |

## Changelog

- **v1.0**: Initial plan created from deep-interview spec (ambiguity: 15%)
- **v1.1**: Applied Architect + Critic improvements:
  - [Critical] Citation index collision resolved — offset-based numbering when web search + RAGFlow both active
  - [Critical] Error propagation specified — `RAGFlowSearchError` thrown in contextEngineering, caught in streamingExecutor to block sending
  - [Critical] `metadata` vs dedicated field resolved — dedicated `ragFlowChunks?: RAGFlowChunk[]` on `UIChatMessage`
  - [Important] i18n key table added (Step 2.5)
  - [Important] Mobile activation indicator added (Step 2.4)
  - [Important] Dataset catalog split: global store vs per-conversation chat store slice (Step 2.2)
  - [Important] Retry policy added: 1 retry with 2s backoff on transient errors (Step 3.1)
  - [Important] Streaming lifecycle specified: chunks attached at message creation, before streaming (Step 3.4)
  - [Important] Per-conversation vs per-agent state justified with design note (Step 2.2)
  - [Minor] Option B steelman strengthened — acknowledged injection responsibility vs data source distinction
  - [Minor] File paths corrected (ContextContainer, FileChunks directory)
