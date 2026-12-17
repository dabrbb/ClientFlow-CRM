import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

type Schemas = components['schemas'];

export type ClientStatus = Schemas['ClientStatus'];
export type Client = Schemas['ClientResponseDto'];
// A user assigned to a client: id, name, role and when. The API gives no email here.
export type ClientManager = Schemas['ClientManagerResponseDto'];
export type ClientsPage = Schemas['ClientsPageResponseDto'];
// The body of POST /clients. Only the name is required; the status is always LEAD on the server.
export type CreateClientBody = Schemas['CreateClientDto'];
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
