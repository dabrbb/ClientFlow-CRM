import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

type Schemas = components['schemas'];

export type Deal = Schemas['DealResponseDto'];
export type DealStage = Schemas['DealStage'];

// The largest value of the database's integer id column. A bigger number cannot be a deal, and the
// API would not answer it with a clean 404.
export const MAX_DEAL_ID = 2_147_483_647;

export function createDealsApi(client: AxiosInstance) {
  return {
    // Every deal the caller may see (a manager: the deals of the clients assigned to them; an admin:
    // all of them). The API has no paging, search or filter here, so the page does those itself.
    async list(signal?: AbortSignal): Promise<Deal[]> {
      const { data } = await client.get<Deal[]>('/deals', { signal });
      return data;
    },

    // One deal. 404 for a deal that is missing, whose client is archived, or (for a manager) whose
    // client is not assigned to them: the API does not tell these apart. A bad id never becomes a request.
    async get(id: number, signal?: AbortSignal): Promise<Deal> {
      if (!Number.isSafeInteger(id) || id < 1 || id > MAX_DEAL_ID) {
        throw new ApiError({ kind: 'validation', message: 'Invalid deal id.' });
      }
      const { data } = await client.get<Deal>(`/deals/${id}`, { signal });
      return data;
    },
  };
}

export const dealsApi = createDealsApi(apiClient);
