import debug from 'debug';

import { ragFlowEnv } from '@/config/ragflow';

import {
  type RAGFlowChunk,
  RagFlowClient,
  type RAGFlowDataset,
  type RAGFlowSearchParams,
} from './client';

const log = debug('lobe-server:ragflow-service');

export interface RagFlowServiceOptions {
  userId?: string;
}

export interface RagFlowResult<T> {
  data?: T;
  error?: { code: string; message: string };
  success: boolean;
}

/**
 * RAGFlow Service
 *
 * Provides a unified interface to RAGFlow API with business logic encapsulation.
 * This service wraps RagFlowClient methods for dataset listing and search.
 *
 * Usage:
 * ```typescript
 * const service = new RagFlowService({ userId });
 * const result = await service.getDatasets();
 * if (result.success) {
 *   console.log(result.data); // RAGFlowDataset[]
 * }
 * ```
 */
export class RagFlowService {
  private client: RagFlowClient;
  private userId?: string;

  constructor(options: RagFlowServiceOptions = {}) {
    this.userId = options.userId;
    this.client = new RagFlowClient();

    log('RagFlowService initialized: userId=%s, enabled=%s', this.userId, this.isEnabled());
  }

  /**
   * Check if RAGFlow is configured and enabled
   */
  isEnabled(): boolean {
    return !!(ragFlowEnv.RAGFLOW_API_URL && ragFlowEnv.RAGFLOW_API_TOKEN);
  }

  /**
   * List all available datasets from RAGFlow
   */
  async getDatasets(): Promise<RagFlowResult<RAGFlowDataset[]>> {
    if (!this.isEnabled()) {
      return {
        error: { code: 'RAGFLOW_NOT_CONFIGURED', message: 'RAGFlow is not configured on server' },
        success: false,
      };
    }

    log('getDatasets: fetching datasets for userId=%s', this.userId);

    const result = await this.client.listDatasets();

    if (!result.success) {
      log('getDatasets: failed: %O', result.error);
      return { error: result.error, success: false };
    }

    log('getDatasets: returned %d datasets', result.data?.length || 0);
    return { data: result.data, success: true };
  }

  /**
   * Search across selected RAGFlow datasets
   */
  async search(params: RAGFlowSearchParams): Promise<RagFlowResult<RAGFlowChunk[]>> {
    if (!this.isEnabled()) {
      return {
        error: { code: 'RAGFLOW_NOT_CONFIGURED', message: 'RAGFlow is not configured on server' },
        success: false,
      };
    }

    log(
      'search: datasets=%s, question="%s", userId=%s',
      params.dataset_ids.join(','),
      params.question.slice(0, 50),
      this.userId,
    );

    const result = await this.client.searchDatasets(params);

    if (!result.success) {
      log('search: failed: %O', result.error);
      return { error: result.error, success: false };
    }

    log('search: returned %d chunks', result.data?.length || 0);
    return { data: result.data, success: true };
  }
}
