import { roleValues } from '@/api/schema';
import {
  limitFromUrl,
  oneOf,
  pageFromUrl,
  toText,
  type PageSize,
} from '@/features/clients/clients-query';
import { compareValues } from '@/features/deals/deals-query';
import type { User } from '@/lib/api/endpoints/users';

export type UserSort = 'name' | 'createdAt';

// The state of the Users page, as it lives in the URL. The API returns every user in one answer, so
// all of it is applied in the browser.
export interface UsersPageParams {
  page: number;
  limit: PageSize;
  search: string;
  role: User['role'] | undefined;
  sort: UserSort;
  order: 'asc' | 'desc';
}

export const USERS_PAGE_DEFAULTS: UsersPageParams = {
  page: 1,
  limit: 10,
  search: '',
  role: undefined,
  sort: 'name',
  order: 'asc',
};

// It always returns every key (the router merges the raw search with this result).
export function validateUsersSearch(search: Record<string, unknown>): UsersPageParams {
  return {
    page: pageFromUrl(search.page),
    limit: limitFromUrl(search.limit),
    search: toText(search.search),
    role: oneOf(search.role, roleValues),
    sort: oneOf(search.sort, ['name', 'createdAt'] as const) ?? USERS_PAGE_DEFAULTS.sort,
    order: oneOf(search.order, ['asc', 'desc'] as const) ?? USERS_PAGE_DEFAULTS.order,
  };
}

export const hasFilters = (params: Pick<UsersPageParams, 'search' | 'role'>): boolean =>
  params.search.trim() !== '' || params.role !== undefined;

// The active column flips; another one starts with A to Z or the newest.
export function sortToggle(
  current: Pick<UsersPageParams, 'sort' | 'order'>,
  column: UserSort,
): Pick<UsersPageParams, 'sort' | 'order'> {
  if (column === current.sort) {
    return { sort: column, order: current.order === 'asc' ? 'desc' : 'asc' };
  }
  return { sort: column, order: column === 'name' ? 'asc' : 'desc' };
}

export interface UsersView {
  rows: User[];
  /** Users after the search and the role filter, before paging. */
  total: number;
  pages: number;
}

export function buildView(users: readonly User[], params: UsersPageParams): UsersView {
  const needle = params.search.trim().toLocaleLowerCase();
  const matching = users
    .filter(
      (user) =>
        (params.role === undefined || user.role === params.role) &&
        `${user.name}\n${user.email}`.toLocaleLowerCase().includes(needle),
    )
    .sort(
      (a, b) =>
        compareValues(a[params.sort], b[params.sort], params.order, params.sort === 'name') ||
        b.id - a.id,
    );
  const offset = (params.page - 1) * params.limit;
  return {
    rows: matching.slice(offset, offset + params.limit),
    total: matching.length,
    pages: Math.ceil(matching.length / params.limit),
  };
}
