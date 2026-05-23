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

/** Supported cross-language retrieval target languages */
export const RAGFLOW_CROSS_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'zh', label: '中文' },
  { code: 'ja', label: '日本語' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'ko', label: '한국어' },
  { code: 'ru', label: 'Русский' },
] as const;

// ─── State ────────────────────────────────────────────────────────────────────

export interface RagFlowState {
  crossLanguages: string[];
  ragFlowSearchError: string | null;
  ragFlowSearchResults: RagFlowSearchChunk[];
  ragFlowSelectedIds: string[];
}

export interface RagFlowAction {
  clearRagFlowSelection: () => void;
  setCrossLanguages: (langs: string[]) => void;
  setRagFlowSearchError: (error: string | null) => void;
  toggleCrossLanguage: (code: string, enabled: boolean) => void;
  toggleRagFlowDataset: (id: string, enabled: boolean) => void;
  useFetchRagFlowDatasets: () => SWRResponse<RagFlowDataset[]>;
}

const FETCH_RAGFLOW_DATASETS_KEY = 'FETCH_RAGFLOW_DATASETS';

const initialState: RagFlowState = {
  crossLanguages: [],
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

  setCrossLanguages: (langs) => {
    set({ crossLanguages: langs }, false, 'setCrossLanguages');
  },

  setRagFlowSearchError: (error) => {
    set({ ragFlowSearchError: error }, false, 'setRagFlowSearchError');
  },

  toggleCrossLanguage: (code, enabled) => {
    const { crossLanguages } = get();
    const nextLangs = enabled
      ? crossLanguages.includes(code)
        ? crossLanguages
        : [...crossLanguages, code]
      : crossLanguages.filter((c) => c !== code);
    set({ crossLanguages: nextLangs }, false, 'toggleCrossLanguage');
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
  crossLanguagesCount: (s: RagFlowState) => s.crossLanguages.length,
  isCrossLanguageEnabled: (s: RagFlowState) => s.crossLanguages.length > 0,
  isRagFlowActive: (s: RagFlowState) => s.ragFlowSelectedIds.length > 0,
  ragFlowSelectedCount: (s: RagFlowState) => s.ragFlowSelectedIds.length,
};
