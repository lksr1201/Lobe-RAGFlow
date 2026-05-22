<!-- Parent: ../AGENTS.md -->

# Services Layer (`src/services/`)

Client-side service layer that wraps API calls (TRPC via `lambdaClient`, REST via `fetch`/SSE). Each service module exposes a class with async methods consumed by the store layer and UI features.

## Service Class Pattern

```ts
import { lambdaClient } from '@/libs/trpc/client';

export class ExampleService {
  getItems = async (params: { id: string }) => {
    return lambdaClient.example.getItems.query(params);
  };

  createItem = async (data: CreateItemInput) => {
    return lambdaClient.example.createItem.mutate(data);
  };
}

export const exampleService = new ExampleService();
```

- One exported class per module, instantiated as a singleton at the bottom of the file.
- Use `lambdaClient.<router>.<procedure>.query()` for reads, `.mutate()` for writes.
- Streaming chat uses `fetchSSE` from `@lobechat/fetch-sse` (see `chat/`).
- Abort/race-condition control via `utils/abortableRequest.ts`.

## Key Files

| File                      | Purpose                                                      |
| ------------------------- | ------------------------------------------------------------ |
| `agent.ts`                | Agent CRUD and market agent normalization                    |
| `aiChat.ts`               | AI chat entry (delegates to `chat/`)                         |
| `aiModel/`, `aiProvider/` | AI model and provider configuration queries                  |
| `config.ts`               | Runtime config fetching                                      |
| `global.ts`               | App version, global config (extends `BusinessGlobalService`) |
| `knowledgeBase.ts`        | Knowledge base CRUD                                          |
| `mcp.ts`                  | MCP (Model Context Protocol) server management               |
| `models.ts`               | Model listing and metadata                                   |
| `ragflow.ts`              | RAGFlow integration — dataset listing and semantic search    |
| `rag.ts`                  | RAG pipeline helpers                                         |
| `search.ts`               | Search API wrapper                                           |
| `share.ts`                | Share link generation                                        |
| `task.ts`                 | Task queue operations                                        |
| `tool.ts`                 | Plugin/tool manifest queries                                 |
| `trace.ts`                | Trace/telemetry submission                                   |
| `upload.ts`               | File upload orchestration                                    |
| `usage.ts`                | Token usage queries                                          |
| `video.ts`, `image.ts`    | Media generation services                                    |
| `webBrowsing.ts`          | Web browsing / search tool backend                           |

## Subdirectories

| Directory            | Purpose                                                                                              |
| -------------------- | ---------------------------------------------------------------------------------------------------- |
| `chat/`              | Chat streaming pipeline, SSE handling, error resolution                                              |
| `chat/mecha/`        | Message pipeline orchestration — context engineering, tool/skill composition, model param resolution |
| `message/`           | Message CRUD via `lambdaClient.message.*`; query context by agent/topic/thread                       |
| `session/`           | Session CRUD (deprecated — migrating to `agent.ts`)                                                  |
| `topic/`             | Topic CRUD                                                                                           |
| `thread/`            | Thread (sub-conversation) CRUD                                                                       |
| `file/`              | File CRUD, knowledge base file binding                                                               |
| `import/`, `export/` | Data import/export                                                                                   |
| `plugin/`            | Plugin install and manifest resolution                                                               |
| `user/`              | User profile, key vault, settings                                                                    |
| `userMemory/`        | User memory CRUD                                                                                     |
| `document/`          | Agent document management                                                                            |
| `home/`, `recent/`   | Home feed and recent items                                                                           |
| `skill/`             | Skill management                                                                                     |
| `utils/`             | Shared helpers (`abortableRequest`)                                                                  |

## For AI Agents

### TRPC Client Usage

All TRPC calls go through `lambdaClient` imported from `@/libs/trpc/client`. The router mirrors `src/server/routers/lambda/`. Read calls use `.query()`, writes use `.mutate()`. Types are inferred from the server router.

### Store Integration

Services are called from Zustand store actions (e.g., `src/store/chat/`, `src/store/agent/`). Stores read local state via selectors and pass context (agent IDs, topic IDs, user settings) to service methods. Services do **not** read from stores directly — they receive params explicitly.

### Chat Pipeline (`chat/mecha/`)

- **`contextEngineering.ts`** — Orchestrates the message pipeline: composes system prompts, resolves agent config, attaches tool/skill context, memory, and document references before sending to the model runtime.
- **`toolSetComposer.ts`** — Resolves which tools (built-in, plugins, Klavis, LobeHub skills) are active for a given agent.
- **`modelParamsResolver.ts`** — Merges model params from agent config, provider defaults, and runtime overrides.
- **`skillEngineering.ts`** / `toolPreload.ts` / `skillPreload.ts` — Preload and activate skills/tools before the LLM call.

### RAGFlow Service (`ragflow.ts`)

Thin wrapper over `lambdaClient.ragflow.*`:

- `listDatasets()` — query available RAGFlow datasets
- `search({ datasetIds, question, topK, similarityThreshold })` — semantic search across datasets

### Error Handling

- TRPC errors surface as typed errors; chat errors are wrapped via `ChatErrorType` from `@lobechat/types` and resolved in `chat/errors/`.
- Network errors in streaming use `fetchSSE` callbacks (`onErrorHandle`, `onFinish`).
- Abort control: `utils/abortableRequest.ts` cancels prior in-flight requests with the same key.

### Header Helpers

- `_header.ts` — `createHeaderWithOpenAI()` builds auth headers (deprecated, for TTS compat).
- `_url.ts`, `_auth.ts` — URL construction and auth token helpers.

## Dependencies

- **TRPC client:** `@/libs/trpc/client` (lambdaClient)
- **Store layer:** `@/store/*` — stores consume services, not the reverse
- **Types:** `@/types/*`, `@lobechat/types`
- **SSE:** `@lobechat/fetch-sse`
- **Model runtime:** `@lobechat/model-runtime`
