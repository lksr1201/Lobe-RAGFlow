# Deep Interview Spec: RAGFlow Knowledge Base Integration

## Metadata
- Interview ID: ragflow-integration-001
- Rounds: 9
- Final Ambiguity Score: 15%
- Type: brownfield
- Generated: 2026-05-22
- Threshold: 0.2
- Status: PASSED

## Clarity Breakdown
| Dimension | Score | Weight | Weighted |
|-----------|-------|--------|----------|
| Goal Clarity | 0.85 | 35% | 0.30 |
| Constraint Clarity | 0.85 | 25% | 0.21 |
| Success Criteria | 0.90 | 25% | 0.23 |
| Context Clarity | 0.75 | 15% | 0.11 |
| **Total Clarity** | | | **0.85** |
| **Ambiguity** | | | **15%** |

## Goal

Integrate RAGFlow knowledge base retrieval into the LobeHub chat input's "+" (Plus) menu. Users can select one or more RAGFlow knowledge bases from a new menu section below the existing upload and knowledge base items. Once selected, each outgoing message triggers a dynamic retrieval from RAGFlow using the message content as the query. Retrieved chunks are injected into the system prompt and displayed as visible citation blocks in the chat.

## Constraints

- **Minimal API scope**: Only two RAGFlow endpoints are used:
  - `GET /api/v1/datasets` — list available knowledge bases
  - `POST /api/v1/datasets/search` — retrieve chunks from selected datasets
- **System-level configuration**: RAGFlow server URL and API token are configured via environment variables (not user-facing settings)
- **Same-server / LAN deployment**: RAGFlow and LobeHub run on the same server or LAN, API calls executed server-side (backend)
- **No knowledge base management**: Users manage knowledge bases directly in the RAGFlow admin UI; LobeHub only reads/lists and searches
- **No RAGFlow SDK**: Use raw REST calls (consistent with the ragchat reference project)

## Non-Goals

- Knowledge base CRUD (create, update, delete) within LobeHub
- Document upload/management within LobeHub
- User-level RAGFlow configuration (no per-user settings UI in this iteration)
- RAGFlow's built-in chat/agent APIs
- Multi-instance RAGFlow support

## Acceptance Criteria

- [ ] **Plus menu entry**: A "RAGFlow" submenu appears in the "+" menu, positioned below the existing "Upload" and "Knowledge Base" items
- [ ] **Knowledge base listing**: Opening the RAGFlow submenu fetches and displays all available datasets from RAGFlow (name + document count)
- [ ] **Multi-select**: Users can check/uncheck multiple knowledge bases simultaneously; selected state is persisted in the current conversation context
- [ ] **Activation indicator**: When one or more RAGFlow knowledge bases are selected, the chat input area shows the selected knowledge base names/count (visible activation state)
- [ ] **Dynamic retrieval**: Each outgoing message triggers a `POST /api/v1/datasets/search` call using the message content as the query, with all selected dataset_ids
- [ ] **System prompt injection**: Retrieved chunks are formatted and injected into the system prompt before sending to the LLM (format: numbered chunks with source document names)
- [ ] **Citation rendering**: LLM responses display citation markers ([1], [2], etc.) that correspond to the retrieved chunks shown in the reference block
- [ ] **Reference blocks**: Retrieved chunks are displayed as collapsible citation cards below the LLM response (showing chunk content excerpt + source document name + similarity score)
- [ ] **Error handling — server unavailable**: When RAGFlow is unreachable and knowledge bases are selected, message sending is **blocked** with an error notification (not silently degraded)
- [ ] **Configuration**: RAGFlow URL and token configured via `RAGFLOW_API_URL` and `RAGFLOW_API_TOKEN` environment variables

## Assumptions Exposed & Resolved

| Assumption | Challenge | Resolution |
|------------|-----------|------------|
| RAGFlow should be a new top-level section vs embedded in existing knowledge base menu | Where in the menu should it go? | New section below upload and knowledge base items — separate from existing knowledge base feature |
| Knowledge base management should be in LobeHub | Do users need to manage KBs here? | No — minimal API only (list + search), management stays in RAGFlow admin UI |
| One-time retrieval vs per-message retrieval | Should retrieval happen once or on every message? | Per-message dynamic retrieval — each message triggers fresh search |
| Transparent injection vs visible citations | Should users see the raw chunks? | Visible citation blocks — users see reference cards with source info |
| Single-select vs multi-select | Is one knowledge base enough? | Multi-select — users can search across multiple datasets simultaneously |
| Graceful degradation on errors | Should errors be silent? | No — block sending when RAGFlow is unavailable and KBs are selected |

## Technical Context

### Existing Codebase Architecture

**Plus button** (`src/features/ChatInput/ActionBar/Plus/index.tsx`):
- Menu items built via `useMemo` in `PlusAction` component
- Three sections: `[...uploadItems, ...knowledgeSectionItems, ...capabilityItems]`
- Menu item type: `ActionDropdownMenuItems` (from `@lobehub/ui`)
- Supports regular items, dividers, groups, submenus (detected by `children` property)
- Knowledge controls delegated to `useKnowledgeControls()` hook

**Chat input flow**:
- Desktop: `src/features/ChatInput/Desktop/index.tsx`
- Mobile: `src/features/ChatInput/Mobile/index.tsx`
- Store: `src/features/ChatInput/store/` (Zustand)
- Send handler: `store/action.ts` → `handleSend`

**Message pipeline**:
- Agent runtime handles LLM calls: `packages/agent-runtime/`
- Server-side routers: `src/server/`
- System prompt construction happens in agent runtime

### RAGFlow Reference Project (`~/workspace/ragchat`)

Two REST endpoints used:
```
GET /api/v1/datasets?page=1&page_size=1000
  → { code: 0, data: { datasets: [...] } }
  Fields: id, name, embd_id, document_count, doc_num

POST /api/v1/datasets/search
  Body: { dataset_ids, question, top_k, similarity_threshold, page, size }
  → { code: 0, data: { chunks: [...], total: N } }
  Fields: chunk_id, content_with_weight, doc_id, docnm_kwd, similarity
```

Authentication: `Authorization: Bearer <RAGFLOW_API_TOKEN>`
Base URL: configurable via `RAGFLOW_API_URL` env var (default: `http://localhost:9380`)

### Integration Points

1. **Backend**: New RAGFlow service in `src/server/` for proxying API calls (keeps token server-side)
2. **Frontend — Plus menu**: New `RAGFlow` submenu in `Plus/index.tsx`, new `useRAGFlowControls()` hook
3. **Frontend — State**: RAGFlow selected datasets stored in chat input store or conversation store
4. **Message pipeline**: Intercept outgoing messages in agent runtime, call RAGFlow search, inject chunks into system prompt
5. **Frontend — Citation display**: New component for rendering retrieved chunks as collapsible reference cards

## Ontology (Key Entities)

| Entity | Type | Fields | Relationships |
|--------|------|--------|---------------|
| RAGFlow Knowledge Base | core domain | id, name, document_count, embedding_model | Selected by user, searched for chunks |
| Plus Menu | supporting | sections (upload, knowledge, ragflow, capabilities) | Contains RAGFlow submenu |
| RAGFlow Selection | core domain | dataset_ids[], activated boolean | Links knowledge bases to conversation context |
| Retrieved Chunk | core domain | chunk_id, content, doc_name, similarity | Result of search, injected into system prompt |
| Citation Block | supporting | chunks[], collapsible | Displayed below LLM response |
| System Config | external | RAGFLOW_API_URL, RAGFLOW_API_TOKEN | Configures RAGFlow connection |

## Ontology Convergence

| Round | Entity Count | New | Changed | Stable | Stability Ratio |
|-------|-------------|-----|---------|--------|----------------|
| 1 | 3 | 3 | - | - | N/A |
| 2 | 4 | 1 | 0 | 3 | 75% |
| 3 | 5 | 1 | 0 | 4 | 80% |
| 4 | 5 | 0 | 0 | 5 | 100% |
| 5 | 6 | 1 | 0 | 5 | 83% |
| 6 | 6 | 0 | 0 | 6 | 100% |
| 7 | 6 | 0 | 0 | 6 | 100% |
| 8 | 6 | 0 | 0 | 6 | 100% |
| 9 | 6 | 0 | 0 | 6 | 100% |

## Interview Transcript

<details>
<summary>Full Q&A (9 rounds)</summary>

### Round 1
**Q:** RAGFlow 知识库在加号菜单中应该出现在什么位置？
**A:** 我们不要上传，我们只用ragflow知识库的检索能力。我准备添加的位置在聊天框的加号里面，放在现在上传文件和图片 资源库的下面。
**Ambiguity:** 74% (Goal: 0.40, Constraints: 0.10, Criteria: 0.10, Context: 0.30)

### Round 2
**Q:** RAGFlow 服务器地址和 API Token 应该如何配置？
**A:** 系统级配置
**Ambiguity:** 67% (Goal: 0.45, Constraints: 0.35, Criteria: 0.10, Context: 0.35)

### Round 3
**Q:** 用户在加号菜单中选中 RAGFlow 知识库后，发送消息时检索是如何发生的？
**A:** 每次消息前检索（推荐）
**Ambiguity:** 53% (Goal: 0.60, Constraints: 0.35, Criteria: 0.50, Context: 0.40)

### Round 4
**Q:** RAGFlow API 的集成范围应该多大？（Contrarian mode）
**A:** 最小 API（推荐）— 只用列表（datasets）+ 检索（search）两个 API
**Ambiguity:** 44% (Goal: 0.60, Constraints: 0.65, Criteria: 0.50, Context: 0.45)

### Round 5
**Q:** RAGFlow 检索结果在聊天中如何呈现给用户？
**A:** 可见引用块
**Ambiguity:** 38% (Goal: 0.65, Constraints: 0.65, Criteria: 0.55, Context: 0.65)

### Round 6
**Q:** 最简版本应该支持单选还是多选？（Simplifier mode）
**A:** 多选
**Ambiguity:** 32% (Goal: 0.75, Constraints: 0.65, Criteria: 0.65, Context: 0.65)

### Round 7
**Q:** RAGFlow 服务器和 LobeHub 的部署关系是怎样的？
**A:** 同服务器/内网
**Ambiguity:** 26% (Goal: 0.75, Constraints: 0.85, Criteria: 0.65, Context: 0.70)

### Round 8
**Q:** 以下哪些验收标准是你认为必须的？（可多选）
**A:** 引用标注, 激活状态可见, 当ragflow不可用时需要有处理
**Ambiguity:** 20% (Goal: 0.85, Constraints: 0.85, Criteria: 0.85, Context: 0.75)

### Round 9
**Q:** 当 RAGFlow 服务器不可用时，用户发消息应该怎么处理？
**A:** 阻止发送
**Ambiguity:** 15% (Goal: 0.85, Constraints: 0.85, Criteria: 0.90, Context: 0.75)

</details>
