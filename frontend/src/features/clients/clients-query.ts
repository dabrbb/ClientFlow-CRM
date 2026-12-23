import { clientStatusValues } from '@/api/schema';
import {
  CLIENTS_DEFAULTS,
  compactClientsQuery,
  type ClientSort,
  type ClientStatus,
  type ClientsListQuery,
  type SortOrder,
} from '@/lib/api/endpoints/clients';
import { formatCount } from '@/lib/format';

export const PAGE_SIZES = [10, 25, 50] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

// Beyond this the offset gets absurd for the database; such a page is treated as page 1.
export const MAX_PAGE = 100_000;

// The state of the Clients page, as it lives in the URL.
export interface ClientsPageParams {
  page: number;
  limit: PageSize;
  search: string;
  status: ClientStatus | undefined;
  sort: ClientSort;
  order: SortOrder;
}

export const CLIENTS_PAGE_DEFAULTS: ClientsPageParams = {
  page: CLIENTS_DEFAULTS.page,
  limit: CLIENTS_DEFAULTS.limit,
  search: '',
  status: undefined,
  sort: CLIENTS_DEFAULTS.sort,
  order: CLIENTS_DEFAULTS.order,
};

// A URL can carry anything, and a repeated parameter arrives as an array: the first value wins.
// The readers below (toWholeNumber, toText, oneOf) are shared with the other list pages (Deals).
function firstValue(raw: unknown): unknown {
  return Array.isArray(raw) ? raw[0] : raw;
}

// Whole numbers only: a number, or a string of plain digits ("2", not "2.5", "1e3", " 2" or "0x2").
export function toWholeNumber(raw: unknown): number | undefined {
  const value = firstValue(raw);
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : undefined;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return undefined;
}

export function toText(raw: unknown): string {
  const value = firstValue(raw);
  if (typeof value === 'string') return value;
  // A router may have turned "123" or "true" into a number or a boolean.
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

export function oneOf<T extends string>(raw: unknown, allowed: readonly T[]): T | undefined {
  const value = firstValue(raw);
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

// The page and page-size checks are shared by every paged list (Clients, Pool).
export function pageFromUrl(raw: unknown): number {
  const page = toWholeNumber(raw);
  return page !== undefined && page >= 1 && page <= MAX_PAGE ? page : CLIENTS_PAGE_DEFAULTS.page;
}

export function limitFromUrl(raw: unknown): PageSize {
  const limit = toWholeNumber(raw);
  return (PAGE_SIZES as readonly number[]).includes(limit ?? NaN)
    ? (limit as PageSize)
    : CLIENTS_PAGE_DEFAULTS.limit;
}

// Turns whatever the URL holds into a complete, valid page state. It always returns every key
// (the router merges the raw search with this result, so a missing key would let a raw value
// through) and never lets an invalid value reach the API, which would answer 400.
export function validateClientsSearch(search: Record<string, unknown>): ClientsPageParams {
  return {
    page: pageFromUrl(search.page),
    limit: limitFromUrl(search.limit),
    search: toText(search.search),
    status: oneOf(search.status, clientStatusValues),
    sort: oneOf(search.sort, ['name', 'createdAt'] as const) ?? CLIENTS_PAGE_DEFAULTS.sort,
    order: oneOf(search.order, ['asc', 'desc'] as const) ?? CLIENTS_PAGE_DEFAULTS.order,
  };
}

// The request for a page state: trimmed search, no blank values, no API defaults.
export function toApiParams(params: ClientsPageParams): ClientsListQuery {
  return compactClientsQuery(params);
}

export interface PageRange {
  from: number;
  to: number;
  total: number;
  /** For example "11–20 of 53"; "0 of 53" when the page holds no rows. */
  text: string;
}

export function describeRange(meta: { page: number; limit: number; total: number }): PageRange {
  const { page, limit, total } = meta;
  const offset = (page - 1) * limit;
  const empty = total === 0 || offset >= total;
  const from = empty ? 0 : offset + 1;
  const to = empty ? 0 : Math.min(page * limit, total);

  const count = formatCount(total);
  const text = empty
    ? `0 of ${count}`
    : from === to
      ? `${formatCount(from)} of ${count}`
      : `${formatCount(from)}–${formatCount(to)} of ${count}`;
  return { from, to, total, text };
}

// What a click on a sortable column header does: the active column flips its direction, another
// column becomes active in its natural direction (names A to Z, dates newest first).
export function sortToggle(
  current: { sort: ClientSort; order: SortOrder },
  column: ClientSort,
): { sort: ClientSort; order: SortOrder } {
  if (column === current.sort) {
    return { sort: column, order: current.order === 'asc' ? 'desc' : 'asc' };
  }
  return { sort: column, order: column === 'name' ? 'asc' : 'desc' };
}

// How each control changes the page state. Changing what is listed starts from page 1; the sort is
// a way of reading the list, so it is never touched here.
type ListState = Pick<ClientsPageParams, 'page' | 'limit' | 'search' | 'status'>;

export function withSearch<T extends ListState>(prev: T, search: string): T {
  return { ...prev, search: search.trim(), page: 1 };
}

export function withStatus<T extends ListState>(prev: T, status: ClientStatus | undefined): T {
  return { ...prev, status, page: 1 };
}

export function withLimit<T extends ListState>(prev: T, limit: PageSize): T {
  return { ...prev, limit, page: 1 };
}

export function cleared<T extends ListState>(prev: T): T {
  return {
    ...prev,
    search: CLIENTS_PAGE_DEFAULTS.search,
    status: CLIENTS_PAGE_DEFAULTS.status,
    limit: CLIENTS_PAGE_DEFAULTS.limit,
    page: 1,
  };
}

// A search or a status is applied: an empty result then means "nothing matches", not "no data".
export function hasFilters(params: Pick<ClientsPageParams, 'search' | 'status'>): boolean {
  return params.search.trim() !== '' || params.status !== undefined;
}

// Something for Clear filters to reset: a filter, or a page size other than the default.
export function canClearFilters(
  params: Pick<ClientsPageParams, 'search' | 'status' | 'limit'>,
): boolean {
  return hasFilters(params) || params.limit !== CLIENTS_PAGE_DEFAULTS.limit;
}
