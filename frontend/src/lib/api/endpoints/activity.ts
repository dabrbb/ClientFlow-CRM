import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';

type Schemas = components['schemas'];

export type Activity = Schemas['ActivityResponseDto'];
export type ActivityPage = Schemas['ActivityListResponseDto'];
export type ActivityAction = Activity['action'];
export type ActivityEntity = Activity['entity'];

export interface ActivityQuery {
  page?: number;
  limit?: number;
  entity?: ActivityEntity;
  action?: ActivityAction;
  userId?: number;
  /** Inclusive. YYYY-MM-DD is midnight UTC. */
  createdAfter?: string;
  /** Exclusive. */
  createdBefore?: string;
}

export function createActivityApi(client: AxiosInstance) {
  return {
    // The audit log, newest first, filtered and paged by the API. Admins only (403 for anyone else).
    async list(query: ActivityQuery, signal?: AbortSignal): Promise<ActivityPage> {
      return (await client.get<ActivityPage>('/activity', { params: query, signal })).data;
    },
  };
}

export const activityApi = createActivityApi(apiClient);
