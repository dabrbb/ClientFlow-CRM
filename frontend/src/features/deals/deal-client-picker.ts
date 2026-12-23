import { compactClientsQuery, type ClientsListQuery } from '@/lib/api/endpoints/clients';

// The client chooser of "New deal", without React. The API has no light "pick a client" call, so it
// reads GET /clients: the first page of at most 100, by name. A search is sent to the server, so a
// client past the first hundred is found by typing; the chooser says when the list is cut short.

export const CLIENT_PICK_LIMIT = 100;

// The client that is chosen: kept apart from the loaded list, so a new search (which replaces the
// list) never forgets the choice.
export interface PickedClient {
  id: number;
  name: string;
}

// What is asked of GET /clients for a typed search (blank means no search).
export function pickerQuery(search: string): ClientsListQuery {
  return compactClientsQuery({ limit: CLIENT_PICK_LIMIT, sort: 'name', order: 'asc', search });
}

// The key of that request, so each search is its own load and a late answer to an old one is dropped.
export const pickerKey = (search: string): string => JSON.stringify(pickerQuery(search));

// A warning for a list that is not the whole answer: the API knows more clients than it sent.
export function incompleteNote(
  meta: { total: number },
  shown: number,
  search: string,
): string | null {
  if (!(meta.total > shown)) return null;
  return search.trim() === ''
    ? `Showing the first ${shown} of ${meta.total} clients. Type a name to find the others.`
    : `Showing the first ${shown} of ${meta.total} clients that match. Type more to narrow the list.`;
}

export const toPicked = (client: { id: number; name: string }): PickedClient => ({
  id: client.id,
  name: client.name,
});
