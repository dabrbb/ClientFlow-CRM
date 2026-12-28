import axios, { type AxiosInstance } from 'axios';
import { env } from '@/lib/env';
import { toApiError } from '@/lib/api/errors';

export const DEFAULT_TIMEOUT_MS = 15_000;

export interface ApiClientOptions {
  /** Base URL without a trailing slash; request paths start with "/". */
  baseURL: string;
  timeoutMs?: number;
}

// Plain JSON client: no authentication, no retries, no caching (those are separate stages).
// Every rejection is an ApiError (see errors.ts).
export function createApiClient({
  baseURL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: ApiClientOptions): AxiosInstance {
  const client = axios.create({
    baseURL,
    timeout: timeoutMs,
    headers: { Accept: 'application/json' },
    // Only the calls that need the refresh cookie turn this on (lib/auth/auth-api.ts).
    withCredentials: false,
  });

  client.interceptors.response.use(
    (response) => response,
    (error: unknown) => Promise.reject(toApiError(error)),
  );

  return client;
}

// The client the app uses. Importing this module validates VITE_API_URL (see lib/env.ts).
export const apiClient = createApiClient({ baseURL: env.API_URL });
