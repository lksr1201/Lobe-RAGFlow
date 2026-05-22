import { type SWRResponse } from 'swr';
import { shallow } from 'zustand/shallow';
import { createWithEqualityFn } from 'zustand/traditional';
import { type StateCreator } from 'zustand/vanilla';

import { mutate, useClientDataSWR } from '@/libs/swr';
import { ragFlowService } from '@/services/ragflow';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RagFlowDataset {
  document_count: number;
  id: string;
  name: string;
}

export interface RagFlowSearchChunk {
  chunk_id: string;
  content_with_weight: string;
  doc_id: string;
  docnm_kwd: string;
  similarity: number;
}

// ─── State ────────────────────────────────────────────────────────────────────

export interface RagFlowState {
  ragFlowSearchError: string | null;
  ragFlowSearchResults: RagFlowSearchChunk[];
  ragFlowSelectedIds: string[];
}

export interface RagFlowAction {
  clearRagFlowSelection: () => void;
  setRagFlowSearchError: (error: string | null) => void;
  toggleRagFlowDataset: (id: string, enabled: boolean) => void;
  useFetchRagFlowDatasets: () => SWRResponse<RagFlowDataset[]>;
}

const FETCH_RAGFLOW_DATASETS_KEY = 'FETCH_RAGFLOW_DATASETS';

const initialState: RagFlowState = {
  ragFlowSearchError: null,
  ragFlowSelectedIds: [],
  ragFlowSearchResults: [],
};

// ─── Store ────────────────────────────────────────────────────────────────────

const store: StateCreator<RagFlowState & RagFlowAction, [['zustand/devtools', never]]> = (
  set,
  get,
) => ({
  ...initialState,

  clearRagFlowSelection: () => {
    set(
      { ragFlowSearchError: null, ragFlowSearchResults: [], ragFlowSelectedIds: [] },
      false,
      'clearRagFlowSelection',
    );
  },

  setRagFlowSearchError: (error) => {
    set({ ragFlowSearchError: error }, false, 'setRagFlowSearchError');
  },

  toggleRagFlowDataset: (id, enabled) => {
    const { ragFlowSelectedIds } = get();
    const nextIds = enabled
      ? ragFlowSelectedIds.includes(id)
        ? ragFlowSelectedIds
        : [...ragFlowSelectedIds, id]
      : ragFlowSelectedIds.filter((i) => i !== id);
    set({ ragFlowSelectedIds: nextIds }, false, 'toggleRagFlowDataset');
  },

  useFetchRagFlowDatasets: () =>
    useClientDataSWR<RagFlowDataset[]>(
      FETCH_RAGFLOW_DATASETS_KEY,
      () => ragFlowService.listDatasets().then((res) => res.datasets),
      { fallbackData: [] },
    ),
});

export const useRagFlowStore = createWithEqualityFn<RagFlowState & RagFlowAction>()(store, shallow);

export const refreshRagFlowDatasets = () => mutate(FETCH_RAGFLOW_DATASETS_KEY);

// ─── Selectors ────────────────────────────────────────────────────────────────

export const ragFlowSelectors = {
  isRagFlowActive: (s: RagFlowState) => s.ragFlowSelectedIds.length > 0,
  ragFlowSelectedCount: (s: RagFlowState) => s.ragFlowSelectedIds.length,
};
