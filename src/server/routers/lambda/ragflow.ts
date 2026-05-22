import { z } from 'zod';

import { authedProcedure, router } from '@/libs/trpc/lambda';
import { RagFlowService } from '@/server/services/ragflow';

const ragFlowProcedure = authedProcedure.use(async (opts) => {
  const { ctx } = opts;

  return opts.next({
    ctx: {
      ragFlowService: new RagFlowService({ userId: ctx.userId }),
    },
  });
});

export const ragFlowRouter = router({
  listDatasets: ragFlowProcedure.query(async ({ ctx }) => {
    const result = await ctx.ragFlowService.getDatasets();
    if (!result.success) {
      return { datasets: [], error: result.error };
    }
    return { datasets: result.data || [] };
  }),

  search: ragFlowProcedure
    .input(
      z.object({
        datasetIds: z.array(z.string()).min(1, 'At least one dataset ID is required'),
        question: z.string().min(1, 'Question is required'),
        similarityThreshold: z.number().min(0).max(1).optional(),
        topK: z.number().int().min(1).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.ragFlowService.search({
        dataset_ids: input.datasetIds,
        question: input.question,
        similarity_threshold: input.similarityThreshold,
        top_k: input.topK,
      });
      if (!result.success) {
        return { chunks: [], error: result.error };
      }
      return { chunks: result.data || [] };
    }),
});
