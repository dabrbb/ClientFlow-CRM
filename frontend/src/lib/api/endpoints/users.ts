import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';

type Schemas = components['schemas'];

// What any signed-in user may know about a coworker: id, name and role. No email. This is the list
// to pick a manager from; GET /users (with emails) is for admins only.
export type Colleague = Schemas['ColleagueResponseDto'];
/** The full record, email included: for admins only. */
export type User = Schemas['UserResponseDto'];

export function createUsersApi(client: AxiosInstance) {
  return {
    // Every user with their email. Admins only (403 for anyone else); no paging or search.
    async list(signal?: AbortSignal): Promise<User[]> {
      return (await client.get<User[]>('/users', { signal })).data;
    },

    // Not repeatable: a second one is a 409. The user is signed out at once.
    async disable(id: number): Promise<User> {
      return (await client.post<User>(`/users/${id}/disable`)).data;
    },

    async enable(id: number): Promise<User> {
      return (await client.post<User>(`/users/${id}/enable`)).data;
    },

    // Everyone who can be given work (disabled users are left out), by name. The API has no paging or search for it.
    async colleagues(signal?: AbortSignal): Promise<Colleague[]> {
      const { data } = await client.get<Colleague[]>('/users/colleagues', { signal });
      return data;
    },
  };
}

export const usersApi = createUsersApi(apiClient);
