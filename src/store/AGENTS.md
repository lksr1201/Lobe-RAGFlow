<!-- Parent: ../AGENTS.md -->

# `src/store/` — Zustand Store Architecture

Centralized state management for LobeHub using **Zustand**. The store directory contains \~30 domain-scoped stores (slices), each following a consistent structure. Stores are consumed via React hooks or accessed imperatively via `getState()`.

## Key Files

| File                               | Purpose                                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`                         | Shared type `StoreSetter<TStore>` — polymorphic `set()` signature used by slices and `ResetableStoreAction`                                       |
| `middleware/createDevtools.ts`     | URL-param-gated devtools wrapper (`?debug=chat` enables `Lobe_chat` devtools)                                                                     |
| `middleware/expose.ts`             | Dev-only: registers `store.getState` on `window.__LOBE_STORES[name]` for live inspection                                                          |
| `utils/flattenActions.ts`          | Merges multiple slice class instances into a plain object, binding methods to their original `this` — solves the spread-of-class-instance problem |
| `utils/resetableStore.ts`          | Abstract `ResetableStoreAction<T>` base class; every store extends it to provide a `reset()` that restores `api.getInitialState()`                |
| `utils/createStoreUpdater.ts`      | Helper for cross-store subscription wiring                                                                                                        |
| `utils/optimisticEngine.ts`        | Optimistic-update engine used by async actions                                                                                                    |
| `utils/preserveSupportedParams.ts` | Param-filtering helper for service calls                                                                                                          |
| `utils/userDataStores.ts`          | Utilities for user-data-scoped stores                                                                                                             |

## Subdirectories (Store Slices)

Each subdirectory is an independent Zustand store. Major stores:

| Slice           | Purpose                                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agent/`        | Agent configuration, presets, and agent-market state                                                                                                                     |
| `agentGroup/`   | Agent group / folder management                                                                                                                                          |
| `aiInfra/`      | AI provider & model infrastructure (providers, models, availability)                                                                                                     |
| `chat/`         | **Core chat store** — messages, topics, threads, threads, plugins, TTS, translation, portal, builtin tools, AI agent/chat. Split into 11 sub-slices under `chat/slices/` |
| `discover/`     | Discovery / marketplace browsing state                                                                                                                                   |
| `document/`     | Document (knowledge-base) management                                                                                                                                     |
| `electron/`     | Electron desktop-app specific state (window, menus)                                                                                                                      |
| `file/`         | File upload/management state                                                                                                                                             |
| `global/`       | Global app state — navigation refs, workspace panes, general UI flags                                                                                                    |
| `home/`         | Home page state                                                                                                                                                          |
| `image/`        | Image generation state                                                                                                                                                   |
| `mention/`      | `@`-mention picker state                                                                                                                                                 |
| `notebook/`     | Notebook / note-taking state                                                                                                                                             |
| `page/`         | Page management (pages feature)                                                                                                                                          |
| `ragflow/`      | **RAGFlow integration** — dataset selection, search chunks, error state (single-file store)                                                                              |
| `serverConfig/` | Server-side config hydrated to client                                                                                                                                    |
| `session/`      | Sessions and session groups                                                                                                                                              |
| `task/`         | Task/todo management                                                                                                                                                     |
| `tool/`         | Plugin / tool registry state                                                                                                                                             |
| `tree/`         | Generic tree UI state                                                                                                                                                    |
| `user/`         | User profile, settings, preferences                                                                                                                                      |
| `userMemory/`   | User memory (long-term memory feature)                                                                                                                                   |
| `video/`        | Video generation state                                                                                                                                                   |

## Store Anatomy (Canonical Layout)

A fully-featured store (e.g. `chat/`, `session/`) follows this layout:

```text
chat/
├── index.ts          # Public re-exports: store, state type, selectors
├── store.ts          # createWithEqualityFn + devtools + subscribeWithSelector
├── initialState.ts   # `initialState` object + state type
├── slices/           # Feature slices (aiChat, message, topic, thread, …)
│   └── <slice>/
│       ├── actions.ts     # Class or function returning slice actions
│       ├── selectors.ts   # Pure functions `(state) => derived`
│       └── initialState.ts
└── selectors.ts      # Aggregated selector re-exports
```

Smaller stores (e.g. `ragflow/`) may collapse everything into a single `index.ts`.

## Patterns for AI Agents

### 1. Store Creation: `createWithEqualityFn` + `shallow`

Every store **must** use `createWithEqualityFn` (from `zustand/traditional`) with `shallow` as the equality function. This prevents unnecessary re-renders when unrelated state fields change.

```ts
import { shallow } from 'zustand/shallow';
import { createWithEqualityFn } from 'zustand/traditional';

export const useFooStore = createWithEqualityFn<FooStore>()(
  subscribeWithSelector(devtools(createStore)),
  shallow,
);
```

### 2. Selector Pattern

Selectors are **pure functions** `(state: StoreState) => Derived`. Components consume them via the hook:

```ts
const count = useChatStore(chatSelectors.messageCount);
// NOT: const { messages } = useChatStore();  // re-renders on every change
```

For selecting multiple fields, return an object and rely on `shallow`:

```ts
const { title, id } = useSessionStore(
  (s) => ({
    title: s.sessions[0]?.title,
    id: s.sessions[0]?.id,
  }),
  shallow,
);
```

### 3. `flattenActions` for Class-Based Slices

Slices are often implemented as classes (for `this` access to `set`/`get`/`api`). `flattenActions` traverses the prototype chain, binds methods, and returns a plain object safe to spread:

```ts
const createStore: StateCreator<MyStore, [['zustand/devtools', never]]> = (...params) => ({
  ...initialState,
  ...flattenActions<MyStoreAction>([
    new SliceA(...params),
    new SliceB(...params),
    new MyStoreResetAction(...params),
  ]),
});
```

**Rule**: If you add a new class-based slice, pass it to `flattenActions`. Never spread a class instance directly — prototype methods will be lost.

### 4. `ResetableStoreAction`

Every store includes a reset action. Extend `ResetableStoreAction<StoreType>` and set `resetActionName` to the devtools action label:

```ts
class ChatStoreResetAction extends ResetableStoreAction<ChatStore> {
  protected readonly resetActionName = 'resetChatStore';
}
```

### 5. SWR Integration

Stores integrate SWR for async data via `useClientDataSWR` from `@/libs/swr`. The SWR hook lives _inside_ the store creator so it has access to `set`/`get`:

```ts
useFetchFoo: () =>
  useClientDataSWR<Foo[]>('FETCH_FOO', () => fooService.list(), { fallbackData: [] }),
```

Trigger refetches imperatively with `mutate(KEY)` — exported as a top-level function (e.g. `refreshRagFlowDatasets`).

### 6. Cross-Store Access

Stores interact via `getState()` — **never** via nested hooks:

```ts
const currentSession = useSessionStore.getState().activeSession();
useChatStore.getState().sendMessage(currentSession.id, text);
```

For subscriptions across stores, use `subscribeWithSelector` middleware + `store.subscribe(selector, listener)`.

### 7. `expose()` for Dev Debugging

Every store calls `expose('name', useStore)` at module scope. In dev, this registers `window.__LOBE_STORES.name()` for live state inspection. Always add this when creating a new store.

### 8. Devtools Gating

Use `createDevtools('storeName')` to wrap the store creator. Devtools only activate when `?debug=storeName` is in the URL — zero production overhead.

## RAGFlow Store (New Addition)

`src/store/ragflow/index.ts` is a **single-file store** (no slices subdirectory) for the RAGFlow knowledge-base integration:

- **State**: `ragFlowSelectedIds: string[]`, `ragFlowSearchResults: RagFlowSearchChunk[]`, `ragFlowSearchError: string | null`
- **Actions**: `toggleRagFlowDataset`, `clearRagFlowSelection`, `setRagFlowSearchError`, `useFetchRagFlowDatasets` (SWR)
- **Selectors**: `ragFlowSelectors.isRagFlowActive`, `ragFlowSelectors.ragFlowSelectedCount`
- **Refetch**: `refreshRagFlowDatasets()` calls `mutate(FETCH_RAGFLOW_DATASETS_KEY)`

If this store grows (e.g. multiple views, search history, citation tracking), refactor into the canonical layout: split `slices/dataset/`, `slices/search/`, add `initialState.ts`, and move selectors into a `selectors/` directory.

## Dependencies

| Package         | Usage                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| `zustand`       | Core store: `createWithEqualityFn`, `StateCreator`, `shallow`, `subscribeWithSelector`, devtools middleware |
| `zustand-utils` | `optionalDevtools` wrapper (conditional devtools activation)                                                |
| `swr`           | Data fetching + cache; `useClientDataSWR` / `mutate` from `@/libs/swr`                                      |
| `@/services/*`  | Service layer called from store actions (e.g. `ragFlowService`, `sessionService`)                           |
| `@/utils/env`   | `isDev` flag for gating `expose()` and dev-only behavior                                                    |

## Checklist When Adding a New Store

1. Create directory under `src/store/<name>/` with `index.ts` (or full canonical layout).
2. Use `createWithEqualityFn` + `shallow` + `subscribeWithSelector` + `createDevtools(name)`.
3. Export a `use<Name>Store` hook and a `get<Name>StoreState` function.
4. Call `expose(name, useStore)` at module scope.
5. If class-based slices are used, aggregate with `flattenActions`.
6. Implement `ResetableStoreAction` subclass for `reset()`.
7. Add selectors as pure functions; never select the whole store in components.
8. For SWR-backed data, expose a `refresh<Name>()` helper that calls `mutate(KEY)`.
