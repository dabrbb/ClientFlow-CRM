import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';

type Schemas = components['schemas'];

// A pool client is a short card: id, name, status and when it was added. The API keeps the
// contacts (email, phone) out on purpose, so a client cannot be worked on without being taken.
export type PoolClient = Schemas['PoolClientDto'];
export type PoolPage = Schemas['PoolResponseDto'];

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
  };
}

export const poolApi = createPoolApi(apiClient);
