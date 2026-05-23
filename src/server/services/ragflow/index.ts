import debug from 'debug';

import { ragFlowEnv } from '@/config/ragflow';
import type { LobeChatDatabase } from '@/database/type';
import { SystemAgentService } from '@/server/services/systemAgent';

import {
  type RAGFlowChunk,
  RagFlowClient,
  type RAGFlowDataset,
  type RAGFlowSearchParams,
} from './client';

const log = debug('lobe-server:ragflow-service');

export interface RagFlowServiceOptions {
  db?: LobeChatDatabase;
  userId?: string;
}

export interface RagFlowResult<T> {
  data?: T;
  error?: { code: string; message: string };
  success: boolean;
}

export interface RagFlowCrossLanguageSearchParams extends RAGFlowSearchParams {
  crossLanguages?: string[];
}

/**
 * RAGFlow Service
 *
 * Provides a unified interface to RAGFlow API with business logic encapsulation.
 * This service wraps RagFlowClient methods for dataset listing and search.
 *
 * Supports cross-language retrieval: when `crossLanguages` is provided,
 * the service translates the query into each target language, runs separate
 * searches, and merges results by deduplication (keeping highest similarity).
 */
export class RagFlowService {
  private client: RagFlowClient;
  private db?: LobeChatDatabase;
  private userId?: string;

  constructor(options: RagFlowServiceOptions = {}) {
    this.db = options.db;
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
   * Search across selected RAGFlow datasets, with optional cross-language expansion.
   *
   * When `crossLanguages` is provided:
   * 1. Translate the query into each target language via SystemAgentService
   * 2. Run a RAGFlow search for each translated query (plus the original)
   * 3. Deduplicate results by chunk_id, keeping the highest similarity score
   */
  async search(params: RagFlowCrossLanguageSearchParams): Promise<RagFlowResult<RAGFlowChunk[]>> {
    if (!this.isEnabled()) {
      return {
        error: { code: 'RAGFLOW_NOT_CONFIGURED', message: 'RAGFlow is not configured on server' },
        success: false,
      };
    }

    const { crossLanguages, ...searchParams } = params;

    log(
      'search: datasets=%s, question="%s", crossLanguages=%s, userId=%s',
      searchParams.dataset_ids.join(','),
      searchParams.question.slice(0, 50),
      crossLanguages?.join(',') || 'none',
      this.userId,
    );

    // Build the list of queries: original + translated for each target language
    const queries: string[] = [searchParams.question];

    if (crossLanguages && crossLanguages.length > 0 && this.db && this.userId) {
      const systemAgent = new SystemAgentService(this.db, this.userId);

      for (const targetLang of crossLanguages) {
        try {
          const translated = await systemAgent.translateQuery({
            query: searchParams.question,
            targetLang,
          });

          if (translated && translated !== searchParams.question) {
            queries.push(translated);
            log(
              'search: cross-language "%s" → "%s" (%s)',
              searchParams.question.slice(0, 30),
              translated.slice(0, 30),
              targetLang,
            );
          }
        } catch (error) {
          log('search: translation failed for %s, skipping: %O', targetLang, error);
        }
      }
    }

    // Run search for each query and collect all chunks
    const allChunks: RAGFlowChunk[] = [];

    for (const query of queries) {
      const result = await this.client.searchDatasets({
        ...searchParams,
        question: query,
      });

      if (result.success && result.data) {
        allChunks.push(...result.data);
      } else {
        log('search: sub-query failed for "%s": %O', query.slice(0, 30), result.error);
      }
    }

    // Deduplicate by chunk_id, keeping highest similarity
    const chunkMap = new Map<string, RAGFlowChunk>();
    for (const chunk of allChunks) {
      const existing = chunkMap.get(chunk.chunk_id);
      if (!existing || chunk.similarity > existing.similarity) {
        chunkMap.set(chunk.chunk_id, chunk);
      }
    }

    const mergedChunks = Array.from(chunkMap.values()).sort((a, b) => b.similarity - a.similarity);

    log('search: %d total chunks → %d after dedup', allChunks.length, mergedChunks.length);
    return { data: mergedChunks, success: true };
  }
}
