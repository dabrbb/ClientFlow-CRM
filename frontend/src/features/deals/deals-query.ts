import { dealStageValues } from '@/api/schema';
import {
  limitFromUrl,
  oneOf,
  pageFromUrl,
  toText,
  toWholeNumber,
  type PageSize,
} from '@/features/clients/clients-query';
import type { Deal, DealStage } from '@/lib/api/endpoints/deals';

export type DealSort = 'title' | 'value' | 'expectedCloseDate' | 'createdAt';
export type DealOrder = 'asc' | 'desc';

export const DEAL_SORTS: readonly DealSort[] = ['title', 'value', 'expectedCloseDate', 'createdAt'];

// The stages a deal can still move from. OPEN in the stage filter means any of them.
export const OPEN_STAGES: readonly DealStage[] = ['NEW', 'QUALIFICATION', 'NEGOTIATION'];
export type StageFilter = DealStage | 'OPEN';
export const STAGE_FILTERS: readonly StageFilter[] = ['OPEN', ...dealStageValues];

// The state of the Deals page, as it lives in the URL. The API returns every deal in one answer, so
// all of it (search, filters, sort, page) is applied here, in the browser.
export interface DealsPageParams {
  page: number;
  limit: PageSize;
  search: string;
  stage: StageFilter | undefined;
  /** The id of a client; only deals of that client are listed. */
  client: number | undefined;
  sort: DealSort;
  order: DealOrder;
}

export const DEALS_PAGE_DEFAULTS: DealsPageParams = {
  page: 1,
  limit: 10,
  search: '',
  stage: undefined,
  client: undefined,
  sort: 'createdAt',
  order: 'desc',
};

// Turns whatever the URL holds into a complete, valid page state. It always returns every key (the
// router merges the raw search with this result, so a missing key would let a raw value through).
export function validateDealsSearch(search: Record<string, unknown>): DealsPageParams {
  const client = toWholeNumber(search.client);
  return {
    page: pageFromUrl(search.page),
    limit: limitFromUrl(search.limit),
    search: toText(search.search),
    stage: oneOf(search.stage, STAGE_FILTERS),
    client: client !== undefined && client >= 1 ? client : undefined,
    sort: oneOf(search.sort, DEAL_SORTS) ?? DEALS_PAGE_DEFAULTS.sort,
    order: oneOf(search.order, ['asc', 'desc'] as const) ?? DEALS_PAGE_DEFAULTS.order,
  };
}

// ---- how each control changes the page state ------------------------------------------------
// Changing what is listed starts from page 1; the sort is a way of reading the list, so it is kept.

export const withSearch = (prev: DealsPageParams, search: string): DealsPageParams => ({
  ...prev,
  search: search.trim(),
  page: 1,
});

export const withStage = (
  prev: DealsPageParams,
  stage: StageFilter | undefined,
): DealsPageParams => ({
  ...prev,
  stage,
  page: 1,
});

export const withClient = (prev: DealsPageParams, client: number | undefined): DealsPageParams => ({
  ...prev,
  client,
  page: 1,
});

export const withLimit = (prev: DealsPageParams, limit: PageSize): DealsPageParams => ({
  ...prev,
  limit,
  page: 1,
});

export function cleared(prev: DealsPageParams): DealsPageParams {
  return {
    ...prev,
    search: DEALS_PAGE_DEFAULTS.search,
    stage: DEALS_PAGE_DEFAULTS.stage,
    client: DEALS_PAGE_DEFAULTS.client,
    limit: DEALS_PAGE_DEFAULTS.limit,
    page: 1,
  };
}

// A search, a stage or a client is applied: an empty result then means "nothing matches".
export function hasFilters(params: Pick<DealsPageParams, 'search' | 'stage' | 'client'>): boolean {
  return params.search.trim() !== '' || params.stage !== undefined || params.client !== undefined;
}

// Something for Clear filters to reset: a filter, or a page size other than the default.
export function canClearFilters(
  params: Pick<DealsPageParams, 'search' | 'stage' | 'client' | 'limit'>,
): boolean {
  return hasFilters(params) || params.limit !== DEALS_PAGE_DEFAULTS.limit;
}

// ---- sorting --------------------------------------------------------------------------------

// What a click on a column header does: the active column flips its direction, another column
// becomes active in its natural direction (titles A to Z, everything else biggest or latest first).
export function sortToggle(
  current: Pick<DealsPageParams, 'sort' | 'order'>,
  column: DealSort,
): Pick<DealsPageParams, 'sort' | 'order'> {
  if (column === current.sort) {
    return { sort: column, order: current.order === 'asc' ? 'desc' : 'asc' };
  }
  return { sort: column, order: column === 'title' ? 'asc' : 'desc' };
}

export interface SortChoice {
  sort: DealSort;
  order: DealOrder;
  label: string;
}

// The same sorts as the column headers, as one list for the toolbar's select (the only way to sort
// on a narrow screen, where some columns are hidden).
export const SORT_CHOICES: readonly SortChoice[] = [
  { sort: 'createdAt', order: 'desc', label: 'Newest first' },
  { sort: 'createdAt', order: 'asc', label: 'Oldest first' },
  { sort: 'title', order: 'asc', label: 'Title A–Z' },
  { sort: 'title', order: 'desc', label: 'Title Z–A' },
  { sort: 'value', order: 'desc', label: 'Value, high to low' },
  { sort: 'value', order: 'asc', label: 'Value, low to high' },
  { sort: 'expectedCloseDate', order: 'asc', label: 'Closing soonest' },
  { sort: 'expectedCloseDate', order: 'desc', label: 'Closing latest' },
];

export const sortChoiceKey = (choice: Pick<SortChoice, 'sort' | 'order'>): string =>
  `${choice.sort}:${choice.order}`;

// A missing value (no amount, no close date) goes last in either direction: it is not "the smallest".
// Titles compare as text (case-insensitive, "Deal 2" before "Deal 10"); the rest compares as it is,
// which is right for numbers and for YYYY-MM-DD / ISO timestamps.
// Shared with the Tasks page.
export function compareValues(
  a: number | string | null,
  b: number | string | null,
  order: 'asc' | 'desc',
  asText: boolean,
) {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const result =
    asText && typeof a === 'string' && typeof b === 'string'
      ? compareText(a, b)
      : +(a > b) - +(a < b);
  return order === 'asc' ? result : -result;
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true });
}

function sortKey(deal: Deal, sort: DealSort): number | string | null {
  switch (sort) {
    case 'title':
      return deal.title;
    case 'value':
      return deal.value;
    // YYYY-MM-DD and ISO timestamps both sort correctly as text.
    case 'expectedCloseDate':
      return deal.expectedCloseDate;
    case 'createdAt':
      return deal.createdAt;
  }
}

// The newest id wins a tie, so equal values always come out in the same order.
export function sortDeals(
  deals: readonly Deal[],
  { sort, order }: Pick<DealsPageParams, 'sort' | 'order'>,
): Deal[] {
  return [...deals].sort(
    (a, b) =>
      compareValues(sortKey(a, sort), sortKey(b, sort), order, sort === 'title') || b.id - a.id,
  );
}

// ---- filtering ------------------------------------------------------------------------------

// The search looks at the deal's title only, ignoring case and surrounding spaces.
export function filterDeals(
  deals: readonly Deal[],
  { search, stage, client }: Pick<DealsPageParams, 'search' | 'stage' | 'client'>,
): Deal[] {
  const needle = search.trim().toLocaleLowerCase();
  return deals.filter(
    (deal) =>
      (stage === undefined ||
        (stage === 'OPEN' ? OPEN_STAGES.includes(deal.stage) : deal.stage === stage)) &&
      (client === undefined || deal.client.id === client) &&
      (needle === '' || deal.title.toLocaleLowerCase().includes(needle)),
  );
}

// The deals of one client, newest first, for the client's page.
export const dealsOfClient = (deals: readonly Deal[], client: number): Deal[] =>
  sortDeals(filterDeals(deals, { search: '', stage: undefined, client }), {
    sort: 'createdAt',
    order: 'desc',
  });

export interface ClientOption {
  id: number;
  name: string;
}

// The clients that have deals, A to Z, for the client filter. A client chosen in the URL that has
// no deal here (a stale link) is kept as a placeholder so the filter never points at nothing.
export function clientOptions(deals: readonly Deal[], selected?: number): ClientOption[] {
  const byId = new Map<number, string>();
  for (const deal of deals) byId.set(deal.client.id, deal.client.name);
  const options = [...byId].map(([id, name]) => ({ id, name }));
  if (selected !== undefined && !byId.has(selected)) {
    options.push({ id: selected, name: `Client #${selected}` });
  }
  return options.sort((a, b) => compareText(a.name, b.name) || a.id - b.id);
}

// ---- paging ---------------------------------------------------------------------------------

export interface DealsView {
  /** The rows of the requested page (empty when that page does not exist). */
  rows: Deal[];
  /** Deals after the search and filters, before paging. */
  total: number;
  /** Deals before any filter. */
  all: number;
  /** At least 1 when there is something to show; 0 for an empty result. */
  pages: number;
  page: number;
  limit: number;
}

// The whole pipeline: filter, sort, then cut out the requested page.
export function buildView(deals: readonly Deal[], params: DealsPageParams): DealsView {
  const filtered = sortDeals(filterDeals(deals, params), params);
  const pages = Math.ceil(filtered.length / params.limit);
  const offset = (params.page - 1) * params.limit;
  return {
    rows: filtered.slice(offset, offset + params.limit),
    total: filtered.length,
    all: deals.length,
    pages,
    page: params.page,
    limit: params.limit,
  };
}
