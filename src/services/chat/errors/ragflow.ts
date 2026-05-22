/**
 * Error thrown when RAGFlow search fails while datasets are selected.
 * Used to block message sending and surface the error to the user.
 */
export class RAGFlowSearchError extends Error {
  /** Whether this error is retryable (transient network/timeout) */
  readonly retryable: boolean;

  constructor(message: string, options?: { cause?: unknown; retryable?: boolean }) {
    super(message, { cause: options?.cause });
    this.name = 'RAGFlowSearchError';
    this.retryable = options?.retryable ?? false;
  }
}
