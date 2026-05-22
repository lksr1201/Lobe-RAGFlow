import type { RAGFlowSearchResult } from '@lobechat/prompts';
import { formatRAGFlowPrompt } from '@lobechat/prompts';
import debug from 'debug';

import { BaseFirstUserContentProvider } from '../base/BaseFirstUserContentProvider';
import type { PipelineContext, ProcessorOptions } from '../types';

declare module '../types' {
  interface PipelineContextMetadataOverrides {
    ragFlowChunksCount?: number;
    ragFlowInjected?: boolean;
  }
}

const log = debug('context-engine:provider:RagFlowInjector');

export interface RagFlowInjectorConfig {
  /** Citation index offset (e.g. when web search citations come first) */
  citationOffset?: number;
  /** RAGFlow search results to inject */
  results?: RAGFlowSearchResult[];
}

/**
 * RAGFlow Injector
 * Injects retrieved RAGFlow knowledge base chunks into context before the first user message
 */
export class RagFlowInjector extends BaseFirstUserContentProvider {
  readonly name = 'RagFlowInjector';

  constructor(
    private config: RagFlowInjectorConfig,
    options: ProcessorOptions = {},
  ) {
    super(options);
  }

  protected buildContent(_context: PipelineContext): string | null {
    const results = this.config.results || [];
    const offset = this.config.citationOffset || 0;

    if (results.length === 0) {
      log('No RAGFlow results to inject');
      return null;
    }

    const formatted = formatRAGFlowPrompt(results, offset);
    log(`RAGFlow injected: ${results.length} chunks with offset ${offset}`);
    return formatted;
  }

  protected async doProcess(context: PipelineContext): Promise<PipelineContext> {
    const result = await super.doProcess(context);

    const results = this.config.results || [];
    if (results.length > 0) {
      result.metadata.ragFlowInjected = true;
      result.metadata.ragFlowChunksCount = results.length;
    }

    return result;
  }
}
