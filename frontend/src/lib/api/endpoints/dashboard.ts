import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';

type Schemas = components['schemas'];

export type DashboardTotals = Schemas['DashboardResponseDto'];
export type Deal = Schemas['DealResponseDto'];
export type Task = Schemas['TaskResponseDto'];
export type ClientsPage = Schemas['ClientsPageResponseDto'];
export type ActivityPage = Schemas['ActivityListResponseDto'];

export const RECENT_LIMIT = 5;

// The reads behind the dashboard. Each takes the AbortSignal of the request that owns it.
export function createDashboardApi(client: AxiosInstance) {
  return {
    async getTotals(signal?: AbortSignal): Promise<DashboardTotals> {
      return (await client.get<DashboardTotals>('/dashboard', { signal })).data;
    },

    // Every deal the caller may see: the API has no paging or filter here.
    async getDeals(signal?: AbortSignal): Promise<Deal[]> {
      return (await client.get<Deal[]>('/deals', { signal })).data;
    },

    // Only tasks assigned to the caller. Also unpaged.
    async getMyTasks(signal?: AbortSignal): Promise<Task[]> {
      return (await client.get<Task[]>('/tasks', { params: { mine: true }, signal })).data;
    },

    async getRecentClients(signal?: AbortSignal): Promise<ClientsPage> {
      return (
        await client.get<ClientsPage>('/clients', {
          params: { limit: RECENT_LIMIT, sort: 'createdAt', order: 'desc' },
          signal,
        })
      ).data;
    },

    // limit=1 because only `meta.total` is wanted.
    async getPoolTotal(signal?: AbortSignal): Promise<number> {
      const { data } = await client.get<Schemas['PoolResponseDto']>('/clients/pool', {
        params: { limit: 1 },
        signal,
      });
      return data.meta.total;
    },

    // Admin only: a manager gets 403, so the dashboard never calls this for one.
    async getRecentActivity(signal?: AbortSignal): Promise<ActivityPage> {
      return (
        await client.get<ActivityPage>('/activity', { params: { limit: RECENT_LIMIT }, signal })
      ).data;
    },
  };
}

export const dashboardApi = createDashboardApi(apiClient);
