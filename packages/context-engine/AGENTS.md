<!-- Parent: ../AGENTS.md -->

# @lobechat/context-engine

Message processing pipeline engine that transforms `UIChatMessage[]` into OpenAI-compatible messages through a 7-phase pipeline.

## Purpose

Takes raw chat messages from the LobeChat UI layer and runs them through a deterministic, configurable pipeline to produce a flat `OpenAIChatMessage[]` ready for LLM API calls. Handles history truncation, system prompt assembly, knowledge/context injection, user-content augmentation, virtual tail messages, tool-call transformation, and final cleanup.

## Key Files

| File                                             | Role                                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `src/engine/messages/MessagesEngine.ts`          | High-level orchestrator — wires all phases into a single `process()` call             |
| `src/pipeline.ts`                                | `ContextEngine` — generic pipeline runner that executes processors/providers in order |
| `src/types.ts`                                   | Core interfaces (`ContextProcessor`, `ContextEngineConfig`, phase enums)              |
| `src/index.ts`                                   | Public barrel export                                                                  |
| `src/base/BaseProcessor.ts`                      | Abstract base for all processors                                                      |
| `src/base/BaseProvider.ts`                       | Abstract base for all providers                                                       |
| `src/base/BaseSystemRoleProvider.ts`             | Abstract base for system-role providers                                               |
| `src/base/BaseFirstUserContentProvider.ts`       | Abstract base for first-user-message augmentation                                     |
| `src/base/BaseLastUserContentProvider.ts`        | Abstract base for last-user-message augmentation                                      |
| `src/base/BaseVirtualLastUserContentProvider.ts` | Abstract base for virtual tail (Phase 4.5) providers                                  |

## Subdirectories

| Directory         | Contents                                                                                                                                                                                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/engine/`     | Top-level engines: `messages/` (MessagesEngine), `skills/`, `tools/` (ToolNameResolver), `topicReference/`                                                                                                                                                                                                    |
| `src/processors/` | Stateful pipeline processors — `HistoryTruncate`, `GroupMessageFlatten`, `ToolCall`, `MessageContent`, `MessageCleanup`, `InputTemplate`, `PlaceholderVariables`, `TaskMessage`, `TasksFlatten`, `AgentCouncilFlatten`, `GroupOrchestrationFilter`, `ReactionFeedback`, etc.                                  |
| `src/providers/`  | Context providers/injectors — `SystemRoleInjector`, `KnowledgeInjector`, `RagFlowInjector`, `UserMemoryInjector`, `ToolDiscoveryProvider`, `SkillContextProvider`, `HistorySummary`, `AgentBuilderContextInjector`, `GroupContextInjector`, `PlanInjector`, `TodoInjector`, `OnboardingContextInjector`, etc. |

## For AI Agents

### Pipeline Phases (execution order)

| #   | Phase                  | What it does                                                                 | Key classes                                                                                                                       |
| --- | ---------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **History Truncation** | Trims conversation history to fit token budget                               | `HistoryTruncateProcessor`                                                                                                        |
| 2   | **System Assembly**    | Builds the system prompt from system role + tool definitions + skill context | `SystemRoleInjector`, `ToolSystemRole`, `SkillContextProvider`, `SystemDateProvider`                                              |
| 3   | **Context Injection**  | Injects knowledge-base and document context into the message stream          | `KnowledgeInjector`, `RagFlowInjector`, `AgentDocumentInjector/*`, `UserMemoryInjector`, `TopicReferenceContextInjector`          |
| 4   | **User Augmentation**  | Enriches the first/last user message with hints, plans, todos                | `OnboardingActionHintInjector`, `PlanInjector`, `TodoInjector`, `PageSelectionsInjector`                                          |
| 4.5 | **Virtual Tail**       | Appends synthetic trailing user messages for models that need them           | `BaseVirtualLastUserContentProvider` subclasses                                                                                   |
| 5   | **Transformation**     | Flattens group messages, reorders tool calls, transforms roles               | `GroupMessageFlattenProcessor`, `ToolCallProcessor`, `ToolMessageReorder`, `GroupRoleTransformProcessor`, `TasksFlattenProcessor` |
| 6   | **Content Processing** | Processes message content — template rendering, placeholder substitution     | `MessageContentProcessor`, `InputTemplateProcessor`, `PlaceholderVariablesProcessor`                                              |
| 7   | **Cleanup**            | Removes empty messages, final sanitization                                   | `MessageCleanupProcessor`                                                                                                         |

### Provider vs Processor Distinction

- **Providers** (in `src/providers/`) supply or inject additional context into the message stream. They implement one of the `Base*Provider` interfaces depending on _where_ they inject (system role, first user message, last user message, virtual tail, or arbitrary message position).
- **Processors** (in `src/processors/`) transform the message array itself — reordering, flattening, filtering, or mutating messages. They extend `BaseProcessor` and receive the full message array.

Rule of thumb: if it _adds_ context → provider. If it _reshapes_ messages → processor.

### RagFlowInjector (Phase 3 Provider)

`src/providers/RagFlowInjector.ts` injects retrieval-augmented generation results from RagFlow into the context during Phase 3. It queries the RagFlow knowledge base and appends relevant document snippets as additional context messages alongside the existing `KnowledgeInjector` flow.

## Dependencies

| Package              | Role                                                               |
| -------------------- | ------------------------------------------------------------------ |
| `@lobechat/prompts`  | System prompt templates and assembly utilities                     |
| `@lobechat/types`    | Shared types (`UIChatMessage`, `OpenAIChatMessage`, model configs) |
| `@lobechat/database` | Database access for knowledge/document retrieval                   |
| `@lobechat/utils`    | Shared utility functions                                           |
| `tokenx`             | Token counting for truncation budget calculations                  |
| `immer`              | Immutable message updates within processors                        |

## Testing

```bash
# Run this package's tests only
cd packages/context-engine && bunx vitest run --silent='passed-only'
```
