<!-- Parent: ../AGENTS.md -->

# src/features/ — Domain Feature Modules

## Purpose

Feature modules follow the **roots vs features** pattern. Each feature is a self-contained domain unit with its own barrel export (`index.ts`), components, hooks, local store/state, and co-located styles. Routes in `src/routes/` are thin shells that compose features; business logic lives here.

## Key Feature Modules

| Feature                                           | Purpose                                                                                   |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `ChatInput/`                                      | Message composer — desktop/mobile variants, action bar, draft storage, input editor       |
| `Conversation/`                                   | Chat display — `ChatList`, `Messages`, `ChatItem`, `Markdown`, `FollowUp`, `TodoProgress` |
| `Conversation/Messages/components/RAGFlowChunks/` | Citation UI for RAGFlow retrieval chunks (chunk items + styles)                           |
| `Conversation/Messages/components/FileChunks/`    | Citation UI for file-based retrieval                                                      |
| `Setting/`                                        | Settings container (`SettingContainer`, `Footer`)                                         |
| `AgentBuilder/`                                   | Agent creation flow — conversation, welcome, topic selector                               |
| `AgentSetting/`                                   | Agent config — meta, prompt, plugin, TTS, documents, opening, self-iteration              |
| `AgentHome/`                                      | Agent home/landing page                                                                   |
| `AgentTaskManager/` / `AgentTasks/`               | Agent task management and task list views                                                 |
| `Pages/` / `PageEditor/` / `PageExplorer/`        | Pages CRUD, canvas editor, file explorer                                                  |
| `FileSidePanel/` / `FileTree/` / `FileViewer/`    | File management UI                                                                        |
| `TopicCanvas/`                                    | Topic sidebar and canvas                                                                  |
| `ChatMiniMap/`                                    | Conversation mini-map overlay                                                             |
| `Messenger/`                                      | Messenger-style chat interface                                                            |
| `MCP/` / `MCPPluginDetail/`                       | MCP server integration UI                                                                 |
| `PluginsUI/` / `PluginSettings/`                  | Plugin rendering and configuration                                                        |
| `Portal/` / `RightPanel/`                         | Portal overlays and right panel host                                                      |
| `Onboarding/`                                     | First-run onboarding flow                                                                 |
| `User/` / `AuthCard/`                             | User profile and auth UI                                                                  |
| `CommandMenu/`                                    | Command palette / command bar                                                             |
| `ModelSelect/` / `ModelParamsControl/`            | Model picker and parameter controls                                                       |

## For AI Agents

### Feature Module Pattern

Every feature follows a consistent internal structure:

```
Feature/
├── index.ts          # Barrel exports — public API surface
├── store/            # Feature-local zustand store (slice pattern)
├── hooks/            # Feature-specific hooks
├── components/       # Sub-components
├── style.ts          # Co-located styles (createStaticStyles preferred)
└── types.ts          # Feature types
```

**Rules:**

1. **Barrel exports**: Each feature exports its public API from `index.ts`. Routes and other features import from the barrel: `import { ChatInput } from '@/features/ChatInput'`.
2. **Feature-local state**: Use a zustand store slice within the feature. The store is created via `createStore` and exposed through a provider + `useXStore` hook.
3. **Styles**: Prefer `createStaticStyles` with `cssVar.*` tokens (zero-runtime). Only use `createStyles` + `token` when runtime computation is genuinely needed.
4. **No cross-feature store access**: Features communicate through props or shared zustand stores in `src/store/`.

### How Features Compose in Routes

Route files under `src/routes/` are thin — they import features and compose layout:

```tsx
// src/routes/(main)/chat/page.tsx
import { Conversation } from '@/features/Conversation';
import { ChatInput } from '@/features/ChatInput';

export default () => (
  <>
    <Conversation />
    <ChatInput />
  </>
);
```

Keep route files free of business logic, hooks, or heavy UI — delegate everything to features.

## Dependencies

- **State**: `zustand` (feature stores + global stores in `src/store/`)
- **UI components**: `@lobehub/ui`, `antd`
- **Styling**: `antd-style` (`createStaticStyles`, `createStyles`, `cssVar`)
- **Data fetching**: `SWR`, TRPC client (`@/services/`)
- **i18n**: `react-i18next` with namespaces from `src/locales/default/`
- **Routing**: `react-router-dom` (hooks only inside features, not in barrel exports)
