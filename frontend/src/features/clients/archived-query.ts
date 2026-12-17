import { limitFromUrl, pageFromUrl, type PageSize } from '@/features/clients/clients-query';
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
