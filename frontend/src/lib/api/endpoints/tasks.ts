import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';

type Schemas = components['schemas'];

export type Task = Schemas['TaskResponseDto'];
export type TaskStatus = Schemas['TaskStatus'];

export function createTasksApi(client: AxiosInstance) {
  return {
    // Every task the caller may see, or with `mine` only those assigned to them. The API has no
    // paging, search, sort or status filter here, so the page does those itself.
    async list({ mine }: { mine: boolean }, signal?: AbortSignal): Promise<Task[]> {
      const params = mine ? { mine: true } : undefined;
      return (await client.get<Task[]>('/tasks', { params, signal })).data;
    },
  };
}

export const tasksApi = createTasksApi(apiClient);
