import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

/**
 * RAGFlow Service Configuration
 *
 * Architecture:
 * - Server-side: RAGFLOW_API_URL and RAGFLOW_API_TOKEN are stored and used only on the server
 * - Client-side: RAGFlow enabled status is provided via serverConfig store (enableRagFlow)
 * - Client calls server APIs which use the API key
 *
 * Security:
 * - API token is NEVER exposed to the client
 * - Client gets enabled status from server config
 */
export const getRagFlowConfig = () => {
  return createEnv({
    client: {},
    runtimeEnv: {
      // Server-side config (never exposed to client)
      RAGFLOW_API_TOKEN: process.env.RAGFLOW_API_TOKEN,
      RAGFLOW_API_URL: process.env.RAGFLOW_API_URL,
    },
    server: {
      RAGFLOW_API_TOKEN: z.string().optional(),
      RAGFLOW_API_URL: z.string().url().optional(),
    },
  });
};

export const ragFlowEnv = getRagFlowConfig();

/**
 * Get RAGFlow API Token (server-side only)
 * IMPORTANT: This should only be called from server-side code
 */
export const getServerRagFlowApiToken = (): string | undefined => {
  if (typeof window !== 'undefined') {
    console.error('[RAGFlow] Attempted to access API token from client-side!');
    return undefined;
  }
  return ragFlowEnv.RAGFLOW_API_TOKEN;
};

/**
 * Get RAGFlow API URL (server-side only)
 */
export const getServerRagFlowApiUrl = (): string | undefined => {
  if (typeof window !== 'undefined') {
    console.error('[RAGFlow] Attempted to access API URL from client-side!');
    return undefined;
  }
  return ragFlowEnv.RAGFLOW_API_URL;
};
