import { limitFromUrl, pageFromUrl, type PageSize } from '@/features/clients/clients-query';
import { compactPoolQuery, type PoolListQuery } from '@/lib/api/endpoints/pool';

// The state of the Pool page, as it lives in the URL: the API has no search, filter or sort for the
// pool (it is always oldest first), so only the page and its size exist.
export interface PoolPageParams {
  page: number;
  limit: PageSize;
}

export const POOL_PAGE_DEFAULTS: PoolPageParams = { page: 1, limit: 10 };

// Same repair rules as the Clients page: always both keys, junk and repeats fall back safely.
export function validatePoolSearch(search: Record<string, unknown>): PoolPageParams {
  return { page: pageFromUrl(search.page), limit: limitFromUrl(search.limit) };
}

export function toPoolApiParams(params: PoolPageParams): PoolListQuery {
  return compactPoolQuery(params);
}
