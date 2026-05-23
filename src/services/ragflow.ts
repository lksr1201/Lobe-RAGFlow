import { lambdaClient } from '@/libs/trpc/client';

export class RagFlowService {
  listDatasets = async () => {
    return lambdaClient.ragflow.listDatasets.query();
  };

  search = async (params: {
    crossLanguages?: string[];
    datasetIds: string[];
    question: string;
    similarityThreshold?: number;
    topK?: number;
  }) => {
    return lambdaClient.ragflow.search.mutate(params);
  };
}

export const ragFlowService = new RagFlowService();
