import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

type Schemas = components['schemas'];

// A pool client is a short card: id, name, status and when it was added. The API keeps the
// contacts (email, phone) out on purpose, so a client cannot be worked on without being taken.
export type PoolClient = Schemas['PoolClientDto'];
export type PoolPage = Schemas['PoolResponseDto'];
// What claiming returns: the full client card (the contacts included).
export type ClaimedClient = Schemas['ClientResponseDto'];

// What the API assumes when a parameter is left out (GET /clients/pool).
export const POOL_API_DEFAULTS = { page: 1, limit: 10 } as const;

export interface PoolListQuery {
  page?: number;
  limit?: number;
}

// Leaves out values equal to the API's own defaults. Safe to apply twice.
export function compactPoolQuery(query: PoolListQuery): PoolListQuery {
  const compact: PoolListQuery = {};
  if (query.page !== undefined && query.page !== POOL_API_DEFAULTS.page) compact.page = query.page;
  if (query.limit !== undefined && query.limit !== POOL_API_DEFAULTS.limit) {
    compact.limit = query.limit;
  }
  return compact;
}

export function createPoolApi(client: AxiosInstance) {
  return {
    // One page of the clients nobody manages yet, oldest first (the order is fixed by the API).
    async list(query: PoolListQuery = {}, signal?: AbortSignal): Promise<PoolPage> {
      const { data } = await client.get<PoolPage>('/clients/pool', {
        params: compactPoolQuery(query),
        signal,
      });
      return data;
    },

    // Takes a pool client: the caller becomes its manager (any signed-in user may, an admin too).
    // POST with no body. 409 when somebody already manages it, 404 when it is gone or archived.
    // Not repeatable: a second claim of the same client is a 409.
    async claim(id: number, signal?: AbortSignal): Promise<ClaimedClient> {
      // Checked here so a bad id never becomes a request (and never a path like /clients/1.5/claim).
      if (!Number.isSafeInteger(id) || id < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      const { data } = await client.post<ClaimedClient>(`/clients/${id}/claim`, undefined, {
        signal,
      });
      return data;
    },
  };
}

export const poolApi = createPoolApi(apiClient);
