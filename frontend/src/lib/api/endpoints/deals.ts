import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';

type Schemas = components['schemas'];

export type Deal = Schemas['DealResponseDto'];
export type DealStage = Schemas['DealStage'];

export function createDealsApi(client: AxiosInstance) {
  return {
    // Every deal the caller may see (a manager: the deals of the clients assigned to them; an admin:
    // all of them). The API has no paging, search or filter here, so the page does those itself.
    async list(signal?: AbortSignal): Promise<Deal[]> {
      const { data } = await client.get<Deal[]>('/deals', { signal });
      return data;
    },
  };
}

export const dealsApi = createDealsApi(apiClient);
