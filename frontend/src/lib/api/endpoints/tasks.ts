import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';

type Schemas = components['schemas'];

export type Task = Schemas['TaskResponseDto'];
export type TaskStatus = Schemas['TaskStatus'];
export type CreateTaskBody = Schemas['CreateTaskDto'];
/** What POST /tasks returns: the bare row, with ids instead of the assignee and the deal. */
export type CreatedTask = Schemas['TaskCreatedResponseDto'];

export function createTasksApi(client: AxiosInstance) {
  return {
    // Every task the caller may see, or with `mine` only those assigned to them. The API has no
    // paging, search, sort or status filter here, so the page does those itself.
    async list({ mine }: { mine: boolean }, signal?: AbortSignal): Promise<Task[]> {
      const params = mine ? { mine: true } : undefined;
      return (await client.get<Task[]>('/tasks', { params, signal })).data;
    },

    // Not repeatable: sending it twice makes two tasks, so a lost answer must be checked against the
    // list before trying again.
    async create(body: CreateTaskBody, signal?: AbortSignal): Promise<CreatedTask> {
      return (await client.post<CreatedTask>('/tasks', body, { signal })).data;
    },
  };
}

export const tasksApi = createTasksApi(apiClient);
