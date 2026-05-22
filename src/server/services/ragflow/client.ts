import debug from 'debug';

import { getServerRagFlowApiToken, getServerRagFlowApiUrl } from '@/config/ragflow';

const log = debug('lobe-server:ragflow-client');

const DEFAULT_TIMEOUT_MS = 10_000;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RAGFlowDataset {
  document_count: number;
  embd_id?: string;
  id: string;
  name: string;
  tenant_id?: string;
}

export interface RAGFlowChunk {
  chunk_id: string;
  content_with_weight: string;
  doc_id: string;
  docnm_kwd: string;
  similarity: number;
}

export interface RAGFlowSearchParams {
  dataset_ids: string[];
  question: string;
  similarity_threshold?: number;
  top_k?: number;
}

export interface RAGFlowResponse<T> {
  code: number;
  data: T;
  message?: string;
}

export interface RAGFlowDatasetListData {
  datasets: RAGFlowDataset[];
}

export interface RAGFlowSearchData {
  chunks: RAGFlowChunk[];
  total: number;
}

export interface RagFlowClientResult<T> {
  data?: T;
  error?: { code: string; message: string };
  success: boolean;
}

// ─── Client ───────────────────────────────────────────────────────────────────

export class RagFlowClient {
  private baseUrl: string;
  private token: string;

  constructor(baseUrl?: string, token?: string) {
    this.baseUrl = (baseUrl || getServerRagFlowApiUrl() || 'http://localhost:9380').replace(
      /\/$/,
      '',
    );
    this.token = token || getServerRagFlowApiToken() || '';
  }

  private async request<T>(path: string, init?: RequestInit): Promise<RagFlowClientResult<T>> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
    };

    log('request: %s %s', init?.method || 'GET', url);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

      const response = await fetch(url, {
        ...init,
        headers: { ...headers, ...(init?.headers as Record<string, string>) },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const text = await response.text().catch(() => 'unknown');
        return {
          error: {
            code: 'RAGFLOW_HTTP_ERROR',
            message: `RAGFlow returned ${response.status}: ${text}`,
          },
          success: false,
        };
      }

      const json: RAGFlowResponse<T> = await response.json();

      if (json.code !== 0) {
        return {
          error: {
            code: 'RAGFLOW_API_ERROR',
            message: json.message || `RAGFlow error code: ${json.code}`,
          },
          success: false,
        };
      }

      return { data: json.data, success: true };
    } catch (error) {
      const err = error as Error;
      const isAbort = err.name === 'AbortError';
      return {
        error: {
          code: isAbort ? 'RAGFLOW_TIMEOUT' : 'RAGFLOW_NETWORK_ERROR',
          message: isAbort
            ? `RAGFlow request timed out after ${DEFAULT_TIMEOUT_MS}ms`
            : err.message,
        },
        success: false,
      };
    }
  }

  async listDatasets(): Promise<RagFlowClientResult<RAGFlowDataset[]>> {
    const result = await this.request<RAGFlowDatasetListData>(
      '/api/v1/datasets?page=1&page_size=1000',
    );
    if (!result.success || !result.data) {
      return { error: result.error, success: false };
    }
    return { data: result.data.datasets, success: true };
  }

  async searchDatasets(params: RAGFlowSearchParams): Promise<RagFlowClientResult<RAGFlowChunk[]>> {
    const result = await this.request<RAGFlowSearchData>('/api/v1/datasets/search', {
      body: JSON.stringify({
        dataset_ids: params.dataset_ids,
        page: 1,
        question: params.question,
        similarity_threshold: params.similarity_threshold ?? 0.2,
        size: 30,
        top_k: params.top_k ?? 10,
      }),
      method: 'POST',
    });
    if (!result.success || !result.data) {
      return { error: result.error, success: false };
    }
    return { data: result.data.chunks, success: true };
  }
}
