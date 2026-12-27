import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { MAX_DEAL_ID } from '@/lib/api/endpoints/deals';

export type Note = components['schemas']['NoteResponseDto'];

function assertId(id: number, what: string): void {
  // Every id column has the same integer type, so the same largest value.
  if (!Number.isSafeInteger(id) || id < 1 || id > MAX_DEAL_ID) {
    throw new ApiError({ kind: 'validation', message: `Invalid ${what} id.` });
  }
}

// The API trims the text too and refuses a blank one; a blank one is never sent.
function toBody(content: string): { content: string } {
  const trimmed = content.trim();
  if (trimmed === '') throw new ApiError({ kind: 'validation', message: 'The note is empty.' });
  return { content: trimmed };
}

export function createNotesApi(client: AxiosInstance) {
  return {
    // Every note of a deal, newest first (the API has no paging here). 404 when the deal is not
    // visible to the caller.
    async list(dealId: number, signal?: AbortSignal): Promise<Note[]> {
      assertId(dealId, 'deal');
      const { data } = await client.get<Note[]>(`/deals/${dealId}/notes`, { signal });
      return data;
    },

    // Not repeatable: sending it twice makes two notes, so a lost answer must be checked against the
    // list before trying again.
    async create(dealId: number, content: string, signal?: AbortSignal): Promise<Note> {
      assertId(dealId, 'deal');
      const { data } = await client.post<Note>(`/deals/${dealId}/notes`, toBody(content), {
        signal,
      });
      return data;
    },
  };
}

export const notesApi = createNotesApi(apiClient);
