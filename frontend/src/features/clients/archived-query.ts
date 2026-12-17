import { limitFromUrl, pageFromUrl, type PageSize } from '@/features/clients/clients-query';
import type { ClientsPage } from '@/lib/api/endpoints/clients';
import { compactPoolQuery, type PoolListQuery } from '@/lib/api/endpoints/pool';

// The state of the Archived page, as it lives in the URL: the archive has no search, filter or sort
// (it is always the most recently archived first), so only the page and its size exist.
export interface ArchivedPageParams {
  page: number;
  limit: PageSize;
}

export const ARCHIVED_PAGE_DEFAULTS: ArchivedPageParams = { page: 1, limit: 10 };

// Same repair rules as the Clients and Pool pages: always both keys, junk and repeats fall back.
export function validateArchivedSearch(search: Record<string, unknown>): ArchivedPageParams {
  return { page: pageFromUrl(search.page), limit: limitFromUrl(search.limit) };
}

export function toArchivedApiParams(params: ArchivedPageParams): PoolListQuery {
  return compactPoolQuery(params);
}

// A page with no rows although the archive is not empty: the page asked for lies past the end.
export function isPastEnd(page: ClientsPage | null): boolean {
  return page !== null && page.data.length === 0 && page.meta.total > 0;
}

// The last page that exists (page 1 for an empty archive).
export function lastPageOf(meta: ClientsPage['meta']): number {
  return Math.max(meta.pages, 1);
}
