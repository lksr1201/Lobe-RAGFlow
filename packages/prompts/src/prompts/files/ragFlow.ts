/**
 * RAGFlow search result chunk for context injection
 */
export interface RAGFlowSearchResult {
  chunkId: string;
  content: string;
  docId: string;
  docName: string;
  similarity: number;
}

/**
 * Format RAGFlow search results as XML-wrapped numbered references
 */
export const formatRAGFlowPrompt = (results: RAGFlowSearchResult[], offset = 0): string => {
  if (!results || results.length === 0) return '';

  const refs = results
    .map((r, i) => {
      const num = i + 1 + offset;
      return `<reference id="${num}" doc="${r.docName}" similarity="${r.similarity.toFixed(2)}">
${r.content}
</reference>`;
    })
    .join('\n');

  return `<ragflow_knowledge totalCount="${results.length}">
<instruction>The following are retrieved chunks from RAGFlow knowledge bases. Use them to answer the user's question. Cite sources using [N] notation where N is the reference id.</instruction>
${refs}
</ragflow_knowledge>`;
};
