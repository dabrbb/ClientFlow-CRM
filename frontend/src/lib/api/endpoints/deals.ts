import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

type Schemas = components['schemas'];

export type Deal = Schemas['DealResponseDto'];
export type DealStage = Schemas['DealStage'];
// The body of POST /deals. The title and the client are required; the stage is always sent here
// (the API defaults to NEW). A missing value or date means "none".
export type CreateDealBody = Schemas['CreateDealDto'];
// The body of PATCH /deals/:id: every key optional. A missing key leaves the field alone; `null`
// (value, expectedCloseDate) clears it; the title and the stage cannot be null. The client of a
// deal cannot be changed, and the API refuses the key.
export type UpdateDealBody = Schemas['UpdateDealDto'];

// The largest value of the database's integer id column. A bigger number cannot be a deal, and the
// API would not answer it with a clean 404.
export const MAX_DEAL_ID = 2_147_483_647;

const MAX_CLIENT_ID = 2_147_483_647;

// What is sent when creating a deal: the title trimmed, the stage and the client as they are, and a
// missing or blank value or date left out (the API reads "no key" as "none"; a blank string would be
// a 400). Safe to apply twice.
export function compactCreateDealBody(body: CreateDealBody): CreateDealBody {
  const compact: CreateDealBody = {
    title: body.title.trim(),
    stage: body.stage,
    clientId: body.clientId,
  };
  if (typeof body.value === 'number') compact.value = body.value;
  const date = body.expectedCloseDate?.trim();
  if (date) compact.expectedCloseDate = date;
  return compact;
}

// What is sent when changing a deal: only the keys given. The title is trimmed; a value of `null`
// stays `null` (clear it); a blank or null close date becomes `null`. A key that is missing stays
// missing: it is never turned into null. Anything that is not title, value, stage or
// expectedCloseDate (the client, for one) is dropped. Safe to apply twice.
export function compactUpdateDealBody(body: UpdateDealBody): UpdateDealBody {
  const compact: UpdateDealBody = {};
  if (body.title !== undefined) compact.title = body.title.trim();
  if (body.value !== undefined) compact.value = body.value;
  if (body.stage !== undefined) compact.stage = body.stage;
  if (body.expectedCloseDate !== undefined) {
    compact.expectedCloseDate = body.expectedCloseDate?.trim() || null;
  }
  return compact;
}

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

    // Creates a deal on a client the caller works with (an admin: any active client). 404 when the
    // client is missing, archived or not the caller's. Not repeatable: the API does not check for
    // duplicates, so sending the same body twice creates two deals; this method never retries. A bad
    // client id never becomes a request.
    async create(body: CreateDealBody, signal?: AbortSignal): Promise<Deal> {
      if (
        !Number.isSafeInteger(body.clientId) ||
        body.clientId < 1 ||
        body.clientId > MAX_CLIENT_ID
      ) {
        throw new ApiError({ kind: 'validation', message: 'Invalid client id.' });
      }
      const { data } = await client.post<Deal>('/deals', compactCreateDealBody(body), { signal });
      return data;
    },

    // Changes the given fields of a deal; a key that is left out is untouched. A closed (WON or
    // LOST) deal can still be edited, but its stage cannot change (409, and then nothing in the
    // request is applied). Sending the same values again gives the same result, so a retry is safe.
    // An empty body never leaves this function (the API answers 400 for it).
    async update(id: number, body: UpdateDealBody, signal?: AbortSignal): Promise<Deal> {
      if (!Number.isSafeInteger(id) || id < 1 || id > MAX_DEAL_ID) {
        throw new ApiError({ kind: 'validation', message: 'Invalid deal id.' });
      }
      const compact = compactUpdateDealBody(body);
      if (Object.keys(compact).length === 0) {
        throw new ApiError({ kind: 'validation', message: 'There is nothing to update.' });
      }
      const { data } = await client.patch<Deal>(`/deals/${id}`, compact, { signal });
      return data;
    },
  };
}

export const dealsApi = createDealsApi(apiClient);
