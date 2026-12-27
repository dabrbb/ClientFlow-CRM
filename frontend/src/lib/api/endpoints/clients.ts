import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';
import { compactPoolQuery, type PoolListQuery } from '@/lib/api/endpoints/pool';
import { ApiError } from '@/lib/api/errors';

type Schemas = components['schemas'];

export type ClientStatus = Schemas['ClientStatus'];
export type Client = Schemas['ClientResponseDto'];
// A user assigned to a client: id, name, role and when. The API gives no email here.
export type ClientManager = Schemas['ClientManagerResponseDto'];
export type ClientsPage = Schemas['ClientsPageResponseDto'];
// The body of POST /clients. Only the name is required; the status is always LEAD on the server.
export type CreateClientBody = Schemas['CreateClientDto'];
// The body of PATCH /clients/:id: every key optional. A missing key leaves the field alone; `null`
// (email, phone) clears it; the name and the status cannot be null.
export type UpdateClientBody = Schemas['UpdateClientDto'];
export type ClientSort = 'name' | 'createdAt';
export type SortOrder = 'asc' | 'desc';

// What the API assumes when a parameter is left out (GET /clients). Sending these values would be
// harmless but noisy, so they are never sent.
export const CLIENTS_DEFAULTS = {
  page: 1,
  limit: 10,
  sort: 'createdAt',
  order: 'desc',
} as const satisfies { page: number; limit: number; sort: ClientSort; order: SortOrder };

// The query of GET /clients, as the API takes it. Every key is optional.
export interface ClientsListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: ClientStatus;
  sort?: ClientSort;
  order?: SortOrder;
}

// Keeps only what the API needs to be told: the search is trimmed and dropped when blank, and any
// value equal to the API's own default is dropped. Safe to apply twice.
export function compactClientsQuery(query: ClientsListQuery): ClientsListQuery {
  const compact: ClientsListQuery = {};
  const search = query.search?.trim();

  if (query.page !== undefined && query.page !== CLIENTS_DEFAULTS.page) compact.page = query.page;
  if (query.limit !== undefined && query.limit !== CLIENTS_DEFAULTS.limit) {
    compact.limit = query.limit;
  }
  if (search) compact.search = search;
  if (query.status !== undefined) compact.status = query.status;
  if (query.sort !== undefined && query.sort !== CLIENTS_DEFAULTS.sort) compact.sort = query.sort;
  if (query.order !== undefined && query.order !== CLIENTS_DEFAULTS.order) {
    compact.order = query.order;
  }
  return compact;
}

// What is sent when creating a client: every value trimmed, and an optional field that is blank
// left out (the API rejects "" for the email and the phone). Safe to apply twice.
export function compactCreateClientBody(body: CreateClientBody): CreateClientBody {
  const compact: CreateClientBody = { name: body.name.trim() };
  const email = body.email?.trim();
  const phone = body.phone?.trim();
  if (email) compact.email = email;
  if (phone) compact.phone = phone;
  return compact;
}

// What is sent when changing a client: only the keys given, strings trimmed, and a blank email or
// phone turned into null (the API refuses "" and clears the field on null). A key that is missing
// stays missing: it is never turned into null. Any other key is dropped.
// Safe to apply twice.
export function compactUpdateClientBody(body: UpdateClientBody): UpdateClientBody {
  const compact: UpdateClientBody = {};
  if (body.name !== undefined) compact.name = body.name.trim();
  if (body.email !== undefined)
    compact.email = body.email === null ? null : body.email.trim() || null;
  if (body.phone !== undefined)
    compact.phone = body.phone === null ? null : body.phone.trim() || null;
  if (body.status !== undefined) compact.status = body.status;
  return compact;
}

export function createClientsApi(client: AxiosInstance) {
  return {
    // One page of the clients the caller may see (a manager: their own; an admin: all active).
    async list(query: ClientsListQuery = {}, signal?: AbortSignal): Promise<ClientsPage> {
      const { data } = await client.get<ClientsPage>('/clients', {
        params: compactClientsQuery(query),
        signal,
      });
      return data;
    },

    // One page of the archive, newest archived first (the order is fixed by the API). ADMIN only: a
    // manager gets 403. Only page and limit exist (the same defaults as the pool); anything else is
    // a 400, so nothing else is ever sent. Every item carries its `deletedAt`.
    async listArchived(query: PoolListQuery = {}, signal?: AbortSignal): Promise<ClientsPage> {
      const { data } = await client.get<ClientsPage>('/clients/archived', {
        params: compactPoolQuery(query),
        signal,
      });
      return data;
    },

    // Archives a client: DELETE /clients/:id, 204 with no body (ADMIN only; a manager gets 403). Only
    // `deletedAt` is set: the managers, deals, tasks and notes are kept and come back with a restore.
    // 404 when the client is missing or already archived. Not repeatable: a second call after a
    // success is a 404, so a lost answer must be checked with a read before trying again.
    async archive(id: number, signal?: AbortSignal): Promise<void> {
      if (!Number.isSafeInteger(id) || id < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      await client.delete(`/clients/${id}`, { signal });
    },

    // Brings an archived client back (ADMIN only; a manager gets 403): POST with no body, 201 with the
    // client's card. The same managers, deals, tasks and notes are visible again. 404 when no such
    // client exists, 409 when it is not archived. Not repeatable: a second call after a success is a
    // 409, so a lost answer must be checked against the archive before trying again.
    async restore(id: number, signal?: AbortSignal): Promise<Client> {
      if (!Number.isSafeInteger(id) || id < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      const { data } = await client.post<Client>(`/clients/${id}/restore`, undefined, { signal });
      return data;
    },

    // One client's full card. 404 for a client that is missing, archived or (for a manager) not
    // assigned to them: the API does not tell these apart. A bad id never becomes a request.
    async get(id: number, signal?: AbortSignal): Promise<Client> {
      if (!Number.isSafeInteger(id) || id < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      const { data } = await client.get<Client>(`/clients/${id}`, { signal });
      return data;
    },

    // The users assigned to a client, oldest assignment first. Empty for a client in the pool (only
    // an admin can open one). Same visibility as get(): 404 when the caller may not see the client.
    async managers(id: number, signal?: AbortSignal): Promise<ClientManager[]> {
      if (!Number.isSafeInteger(id) || id < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      const { data } = await client.get<ClientManager[]>(`/clients/${id}/managers`, { signal });
      return data;
    },

    // Changes the given fields of a client and returns the whole updated card. PATCH: a field left
    // out is untouched. Sending the same values again gives the same result, so a retry is safe.
    // An empty body never leaves this function (the API answers 400 for it).
    async update(id: number, body: UpdateClientBody, signal?: AbortSignal): Promise<Client> {
      if (!Number.isSafeInteger(id) || id < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      const compact = compactUpdateClientBody(body);
      if (Object.keys(compact).length === 0) {
        throw new ApiError({ kind: 'validation', message: 'There is nothing to update.' });
      }
      const { data } = await client.patch<Client>(`/clients/${id}`, compact, { signal });
      return data;
    },

    // Assigns a user to a client. Any manager of the client or an admin may; the user can be anyone,
    // an admin included. 201 returns the new link. 409 when the user is already assigned, 404 when
    // the client is not visible to the caller or the user does not exist. Not repeatable: sending it
    // twice gives a 409, so a lost answer must be checked against the list before trying again.
    async addManager(
      clientId: number,
      userId: number,
      signal?: AbortSignal,
    ): Promise<ClientManager> {
      if (!Number.isSafeInteger(clientId) || clientId < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      if (!Number.isSafeInteger(userId) || userId < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid user id.' });
      }
      const { data } = await client.post<ClientManager>(
        `/clients/${clientId}/managers`,
        { userId },
        { signal },
      );
      return data;
    },

    // Takes one manager off a client: DELETE /clients/:id/managers/:userId, 204 with no body. Any
    // assigned manager or an admin may remove anyone, themselves and the last manager included (the
    // client then returns to the pool). 404 when the client is not visible to the caller or the user
    // is not assigned, 409 while that user has open tasks on the client's deals. Not repeatable: a
    // second call after a success is a 404, so a lost answer must be checked against the list.
    async removeManager(clientId: number, userId: number, signal?: AbortSignal): Promise<void> {
      if (!Number.isSafeInteger(clientId) || clientId < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      if (!Number.isSafeInteger(userId) || userId < 1) {
        throw new ApiError({ kind: 'validation', message: 'Invalid user id.' });
      }
      await client.delete(`/clients/${clientId}/managers/${userId}`, { signal });
    },

    // Creates a client (ADMIN only; a manager gets 403). It starts in the pool. Not repeatable:
    // the API does not check for duplicates, so sending the same body twice creates two clients.
    async create(body: CreateClientBody, signal?: AbortSignal): Promise<Client> {
      const { data } = await client.post<Client>('/clients', compactCreateClientBody(body), {
        signal,
      });
      return data;
    },
  };
}

export const clientsApi = createClientsApi(apiClient);
