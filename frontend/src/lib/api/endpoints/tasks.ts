import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

type Schemas = components['schemas'];

export type Task = Schemas['TaskResponseDto'];
export type TaskStatus = Schemas['TaskStatus'];
export type CreateTaskBody = Schemas['CreateTaskDto'];
// Every key optional: a missing key leaves the field alone, `null` clears the description or the due
// date. The deal of a task cannot be changed.
export type UpdateTaskBody = Schemas['UpdateTaskDto'];
/** What POST /tasks returns: the bare row, with ids instead of the assignee and the deal. */
export type CreatedTask = Schemas['TaskCreatedResponseDto'];

function assertId(id: number): void {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ApiError({ kind: 'validation', message: 'Invalid task id.' });
  }
}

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

    async get(id: number, signal?: AbortSignal): Promise<Task> {
      assertId(id);
      return (await client.get<Task>(`/tasks/${id}`, { signal })).data;
    },

    // Sending the same values again gives the same result, so a retry is safe. 404 when the task is
    // not visible; 409 when a closed task would be reopened for someone who left the client.
    async update(id: number, body: UpdateTaskBody, signal?: AbortSignal): Promise<Task> {
      assertId(id);
      return (await client.patch<Task>(`/tasks/${id}`, body, { signal })).data;
    },
  };
}

export const tasksApi = createTasksApi(apiClient);
