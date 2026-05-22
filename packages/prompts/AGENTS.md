<!-- Parent: ../AGENTS.md -->

# @lobechat/prompts

Shared prompt formatting utilities and type definitions for context injection into LLM conversations.

## Purpose

This package constructs structured prompt segments that wrap user content (files, images, videos, knowledge base chunks, RAGFlow results) in XML tags so the LLM can distinguish system-injected context from user queries. It does **not** call any AI model — it only produces strings.

## Key Files

| Path                                                          | Role                                                                                                      |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `src/prompts/files/index.ts`                                  | Composes `filesPrompts()` — combines image, video, and file formatters into a single `<files_info>` block |
| `src/prompts/files/ragFlow.ts`                                | `RAGFlowSearchResult` type and `formatRAGFlowPrompt()`                                                    |
| `src/prompts/files/knowledgeBase.ts`                          | `promptAgentKnowledge()` — formats knowledge-base chunks                                                  |
| `src/prompts/files/image.ts`                                  | `imagesPrompts()` — formats `ChatImageItem[]`                                                             |
| `src/prompts/files/video.ts`                                  | `videosPrompts()` — formats `ChatVideoItem[]`                                                             |
| `src/prompts/files/file.ts`                                   | `filePrompts()` — formats `ChatFileItem[]`                                                                |
| `src/agents/`, `src/chains/`, `src/contexts/`, `src/prompts/` | Top-level barrels re-exported from `src/index.ts`                                                         |

## For AI Agents

### XML-Wrapped Prompt Pattern

All formatters wrap output in XML tags. The two main knowledge-injection wrappers are:

```xml
<agent_knowledge totalCount="N">
  <instruction>...</instruction>
  <reference id="1" doc="..." similarity="0.92">chunk text</reference>
  ...
</agent_knowledge>
```

```xml
<ragflow_knowledge totalCount="N">
  <instruction>...Cite sources using [N] notation...</instruction>
  <reference id="1" doc="..." similarity="0.95">chunk text</reference>
  ...
</ragflow_knowledge>
```

### Numbered References and Citation Markers

- Each `<reference>` gets a sequential `id` attribute (1-based, with optional `offset` for continuation).
- The `<instruction>` block tells the LLM to cite using `[N]` where N matches `reference id`.
- `formatRAGFlowPrompt(results, offset?)` accepts an offset so multiple knowledge sources can share a single numbering space without collisions.

### RAGFlow Types

```ts
interface RAGFlowSearchResult {
  chunkId: string;
  content: string;
  docId: string;
  docName: string;
  similarity: number;
}

function formatRAGFlowPrompt(results: RAGFlowSearchResult[], offset?: number): string;
```

Returns an empty string when `results` is empty — callers can safely concatenate without extra guards.

### File Context Wrapper

`filesPrompts()` wraps images, files, and videos in a `<!-- SYSTEM CONTEXT -->` comment block with a `<context.instruction>` preamble and `<files_info>` tag. This separates injected context from the user's actual query.

## Dependencies

- **`@lobechat/types`** — `ChatFileItem`, `ChatImageItem`, `ChatVideoItem` interfaces used by file formatters.

## Testing

```bash
# Run tests for this package only
cd packages/prompts && bunx vitest run --silent='passed-only'
```
