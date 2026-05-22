// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RagFlowService } from './index';

vi.mock('debug', () => ({
  default: vi.fn(() => vi.fn()),
}));

vi.mock('@/config/ragflow', () => ({
  ragFlowEnv: {
    RAGFLOW_API_TOKEN: 'test-token',
    RAGFLOW_API_URL: 'http://localhost:9380',
  },
}));

vi.mock('./client', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    RagFlowClient: vi.fn().mockImplementation(() => ({
      listDatasets: vi.fn().mockResolvedValue({
        data: [
          { document_count: 5, id: 'ds-1', name: 'Dataset One' },
          { document_count: 10, id: 'ds-2', name: 'Dataset Two' },
        ],
        success: true,
      }),
      searchDatasets: vi.fn().mockResolvedValue({
        data: [
          {
            chunk_id: 'chunk-1',
            content_with_weight: 'test content',
            doc_id: 'doc-1',
            docnm_kwd: 'doc.txt',
            similarity: 0.85,
          },
        ],
        success: true,
      }),
    })),
  };
});

describe('RagFlowService', () => {
  let service: RagFlowService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new RagFlowService({ userId: 'user-1' });
  });

  describe('isEnabled', () => {
    it('returns true when both URL and token are configured', () => {
      expect(service.isEnabled()).toBe(true);
    });
  });

  describe('getDatasets', () => {
    it('returns datasets on success', async () => {
      const result = await service.getDatasets();

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.data?.[0].id).toBe('ds-1');
      expect(result.data?.[1].name).toBe('Dataset Two');
    });
  });

  describe('search', () => {
    it('returns chunks on success', async () => {
      const result = await service.search({
        dataset_ids: ['ds-1'],
        question: 'test question',
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data?.[0].chunk_id).toBe('chunk-1');
      expect(result.data?.[0].similarity).toBe(0.85);
    });
  });
});

describe('RagFlowService (disabled)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock('@/config/ragflow', () => ({
      ragFlowEnv: {
        RAGFLOW_API_TOKEN: undefined,
        RAGFLOW_API_URL: undefined,
      },
    }));
    vi.doMock('debug', () => ({
      default: vi.fn(() => vi.fn()),
    }));
  });

  it('returns error when RAGFlow is not configured', async () => {
    const { RagFlowService: DisabledService } = await import('./index');
    const disabledService = new DisabledService();

    expect(disabledService.isEnabled()).toBe(false);

    const datasetResult = await disabledService.getDatasets();
    expect(datasetResult.success).toBe(false);
    expect(datasetResult.error?.code).toBe('RAGFLOW_NOT_CONFIGURED');

    const searchResult = await disabledService.search({
      dataset_ids: ['ds-1'],
      question: 'test',
    });
    expect(searchResult.success).toBe(false);
    expect(searchResult.error?.code).toBe('RAGFLOW_NOT_CONFIGURED');
  });
});
