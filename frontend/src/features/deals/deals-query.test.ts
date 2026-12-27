import { describe, expect, it } from 'vitest';
import { parseSearch, stringifySearch } from '@/app/router/search-params';
import {
  DEALS_PAGE_DEFAULTS,
  SORT_CHOICES,
  buildView,
  canClearFilters,
  cleared,
  clientOptions,
  dealsOfClient,
  filterDeals,
  hasFilters,
  sortChoiceKey,
  sortDeals,
  sortToggle,
  validateDealsSearch,
  withClient,
  withLimit,
  withSearch,
  withStage,
  type DealsPageParams,
} from '@/features/deals/deals-query';
import { MAX_PAGE } from '@/features/clients/clients-query';
import { deal } from '@/test/fixtures';

const KEYS = ['client', 'limit', 'order', 'page', 'search', 'sort', 'stage'];
const ids = (deals: readonly { id: number }[]) => deals.map((d) => d.id);
const params = (overrides: Partial<DealsPageParams> = {}): DealsPageParams => ({
  ...DEALS_PAGE_DEFAULTS,
  ...overrides,
});
const acme = { id: 1, name: 'Acme', email: null, phone: null, status: 'ACTIVE' as const };
const beta = { id: 2, name: 'beta Corp', email: null, phone: null, status: 'LEAD' as const };

describe('validateDealsSearch (the URL state)', () => {
  it('turns an empty URL into the defaults, with every key present', () => {
    const result = validateDealsSearch({});
    expect(result).toEqual(DEALS_PAGE_DEFAULTS);
    expect(Object.keys(result).sort()).toEqual(KEYS);
    expect('stage' in result && 'client' in result).toBe(true);
  });

  it('keeps valid values (numbers or digit strings)', () => {
    expect(
      validateDealsSearch({
        page: '3',
        limit: 25,
        search: 'web',
        stage: 'WON',
        client: '12',
        sort: 'value',
        order: 'asc',
      }),
    ).toEqual({
      page: 3,
      limit: 25,
      search: 'web',
      stage: 'WON',
      client: 12,
      sort: 'value',
      order: 'asc',
    });
  });

  it('repairs junk instead of passing it on', () => {
    expect(
      validateDealsSearch({
        page: '0',
        limit: '7',
        stage: 'won',
        client: '0',
        sort: 'password',
        order: 'sideways',
      }),
    ).toEqual(DEALS_PAGE_DEFAULTS);
    for (const page of ['-1', '1.5', '1e3', ' 2', 'abc', '', String(MAX_PAGE + 1)]) {
      expect(validateDealsSearch({ page }).page).toBe(1);
    }
    for (const client of ['-3', '2.5', 'x', '', '1e3']) {
      expect(validateDealsSearch({ client }).client).toBeUndefined();
    }
  });

  it('a repeated parameter uses its first value', () => {
    const result = validateDealsSearch({
      stage: ['LOST', 'WON'],
      client: ['5', '6'],
      page: ['2', '9'],
    });
    expect([result.stage, result.client, result.page]).toEqual(['LOST', 5, 2]);
  });

  it('keeps a search that a router turned into a number or boolean as text', () => {
    expect(validateDealsSearch({ search: 123 }).search).toBe('123');
    expect(validateDealsSearch({ search: true }).search).toBe('true');
    expect(validateDealsSearch({ search: null }).search).toBe('');
  });

  it('survives a trip through the URL text unchanged', () => {
    const state = params({
      page: 4,
      limit: 50,
      search: '1.50 & co %',
      stage: 'NEGOTIATION',
      client: 9,
      sort: 'expectedCloseDate',
      order: 'asc',
    });
    const url = stringifySearch(state as unknown as Record<string, unknown>);
    expect(validateDealsSearch(parseSearch(url))).toEqual(state);
  });
});

describe('how the controls change the state', () => {
  const base = params({
    page: 5,
    search: 'x',
    stage: 'WON',
    client: 3,
    sort: 'title',
    order: 'asc',
  });

  it('search, stage, client and limit go back to page 1 and keep the sort', () => {
    for (const next of [
      withSearch(base, '  web  '),
      withStage(base, 'LOST'),
      withClient(base, 4),
      withLimit(base, 50),
    ]) {
      expect(next.page).toBe(1);
      expect([next.sort, next.order]).toEqual(['title', 'asc']);
    }
    expect(withSearch(base, '  web  ').search).toBe('web');
    expect(withStage(base, undefined).stage).toBeUndefined();
    expect(withClient(base, undefined).client).toBeUndefined();
  });

  it('clear resets the filters and the page size, not the sort', () => {
    expect(cleared({ ...base, limit: 50 })).toEqual(
      params({ sort: 'title', order: 'asc', page: 1 }),
    );
  });

  it('knows when there are filters and when there is something to clear', () => {
    expect(hasFilters(params())).toBe(false);
    expect(hasFilters(params({ search: '  ' }))).toBe(false);
    expect(hasFilters(params({ stage: 'NEW' }))).toBe(true);
    expect(hasFilters(params({ client: 1 }))).toBe(true);
    expect(canClearFilters(params({ limit: 25 }))).toBe(true);
    expect(canClearFilters(params({ sort: 'title' }))).toBe(false);
  });

  it('a click on a header flips the active column and starts another in its natural order', () => {
    expect(sortToggle({ sort: 'createdAt', order: 'desc' }, 'createdAt')).toEqual({
      sort: 'createdAt',
      order: 'asc',
    });
    expect(sortToggle({ sort: 'createdAt', order: 'desc' }, 'title')).toEqual({
      sort: 'title',
      order: 'asc',
    });
    expect(sortToggle({ sort: 'title', order: 'asc' }, 'value')).toEqual({
      sort: 'value',
      order: 'desc',
    });
  });

  it('the sort choices cover every column in both directions exactly once', () => {
    const keys = SORT_CHOICES.map(sortChoiceKey);
    expect(new Set(keys).size).toBe(8);
    for (const sort of ['title', 'value', 'expectedCloseDate', 'createdAt']) {
      for (const order of ['asc', 'desc']) expect(keys).toContain(`${sort}:${order}`);
    }
  });
});

it('OPEN is a valid stage filter in the URL', () => {
  expect(validateDealsSearch({ stage: 'OPEN' }).stage).toBe('OPEN');
  expect(validateDealsSearch({ stage: 'open' }).stage).toBeUndefined();
});

describe('filterDeals', () => {
  const deals = [
    deal({ id: 1, title: 'Website redesign', stage: 'NEW', client: acme }),
    deal({ id: 2, title: 'WEB hosting', stage: 'WON', client: beta }),
    deal({ id: 3, title: 'Mobile app', stage: 'WON', client: acme }),
    deal({ id: 4, title: 'Audit (Q4)', stage: 'LOST', client: beta }),
  ];

  it('no filters keeps everything', () => {
    expect(ids(filterDeals(deals, params()))).toEqual([1, 2, 3, 4]);
  });

  it('searches the title, ignoring case and surrounding spaces', () => {
    expect(ids(filterDeals(deals, params({ search: 'web' })))).toEqual([1, 2]);
    expect(ids(filterDeals(deals, params({ search: '  MOBILE ' })))).toEqual([3]);
  });

  it('searches text as text, not as a pattern', () => {
    expect(ids(filterDeals(deals, params({ search: '(q4)' })))).toEqual([4]);
    expect(ids(filterDeals(deals, params({ search: '.*' })))).toEqual([]);
  });

  it('does not search the client name', () => {
    expect(filterDeals(deals, params({ search: 'acme' }))).toEqual([]);
  });

  it('filters by stage and by client', () => {
    expect(ids(filterDeals(deals, params({ stage: 'WON' })))).toEqual([2, 3]);
    expect(ids(filterDeals(deals, params({ client: 1 })))).toEqual([1, 3]);
    expect(ids(filterDeals(deals, params({ client: 99 })))).toEqual([]);
  });

  it('combines the search and both filters (all must match)', () => {
    expect(ids(filterDeals(deals, params({ search: 'web', stage: 'WON', client: 2 })))).toEqual([
      2,
    ]);
    expect(ids(filterDeals(deals, params({ search: 'web', stage: 'WON', client: 1 })))).toEqual([]);
  });

  it('does not change the list it is given', () => {
    const copy = [...deals];
    filterDeals(deals, params({ stage: 'WON' }));
    expect(deals).toEqual(copy);
  });
});

describe('sortDeals', () => {
  const deals = [
    deal({
      id: 1,
      title: 'beta',
      value: 200,
      expectedCloseDate: '2026-12-10',
      createdAt: '2026-01-02T00:00:00Z',
    }),
    deal({
      id: 2,
      title: 'Alpha',
      value: null,
      expectedCloseDate: null,
      createdAt: '2026-01-03T00:00:00Z',
    }),
    deal({
      id: 3,
      title: 'Deal 10',
      value: 50,
      expectedCloseDate: '2026-12-01',
      createdAt: '2026-01-01T00:00:00Z',
    }),
    deal({
      id: 4,
      title: 'Deal 2',
      value: 200,
      expectedCloseDate: null,
      createdAt: '2026-01-04T00:00:00Z',
    }),
  ];
  const order = (sort: DealsPageParams['sort'], dir: 'asc' | 'desc') =>
    ids(sortDeals(deals, { sort, order: dir }));

  it('sorts titles as text, ignoring case, numbers by value', () => {
    expect(order('title', 'asc')).toEqual([2, 1, 4, 3]);
    expect(order('title', 'desc')).toEqual([3, 4, 1, 2]);
  });

  it('sorts by amount and keeps deals without one last in both directions', () => {
    expect(order('value', 'asc')).toEqual([3, 4, 1, 2]);
    expect(order('value', 'desc')).toEqual([4, 1, 3, 2]);
  });

  it('sorts by close date and keeps deals without one last in both directions', () => {
    expect(order('expectedCloseDate', 'asc')).toEqual([3, 1, 4, 2]);
    expect(order('expectedCloseDate', 'desc')).toEqual([1, 3, 4, 2]);
  });

  it('sorts by created date', () => {
    expect(order('createdAt', 'desc')).toEqual([4, 2, 1, 3]);
    expect(order('createdAt', 'asc')).toEqual([3, 1, 2, 4]);
  });

  it('equal values come out in the same order every time (newest id first)', () => {
    expect(order('value', 'desc').slice(0, 2)).toEqual([4, 1]);
    expect(ids(sortDeals([...deals].reverse(), { sort: 'value', order: 'desc' }))).toEqual(
      order('value', 'desc'),
    );
  });

  it('does not change the list it is given', () => {
    const before = ids(deals);
    sortDeals(deals, { sort: 'title', order: 'asc' });
    expect(ids(deals)).toEqual(before);
  });
});

describe('clientOptions', () => {
  it('lists each client once, A to Z regardless of case', () => {
    const deals = [
      deal({ id: 1, client: beta }),
      deal({ id: 2, client: acme }),
      deal({ id: 3, client: beta }),
    ];
    expect(clientOptions(deals)).toEqual([
      { id: 1, name: 'Acme' },
      { id: 2, name: 'beta Corp' },
    ]);
  });

  it('keeps a client from the URL that has no deal as a placeholder', () => {
    const options = clientOptions([deal({ client: acme })], 77);
    expect(options).toContainEqual({ id: 77, name: 'Client #77' });
    expect(clientOptions([deal({ client: acme })], 1)).toHaveLength(1);
  });

  it('is empty when there are no deals', () => {
    expect(clientOptions([])).toEqual([]);
  });
});

describe('buildView (filter, sort, page)', () => {
  const many = Array.from({ length: 23 }, (_, i) =>
    deal({
      id: i + 1,
      title: `Deal ${String(i + 1).padStart(2, '0')}`,
      stage: i % 2 ? 'WON' : 'NEW',
    }),
  );

  it('cuts the requested page out of the sorted list', () => {
    const view = buildView(many, params({ sort: 'title', order: 'asc', page: 2 }));
    expect(ids(view.rows)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect([view.total, view.all, view.pages, view.page, view.limit]).toEqual([23, 23, 3, 2, 10]);
  });

  it('the last page holds the remainder', () => {
    expect(ids(buildView(many, params({ sort: 'title', order: 'asc', page: 3 })).rows)).toEqual([
      21, 22, 23,
    ]);
  });

  it('counts pages after filtering, and keeps the unfiltered count', () => {
    const view = buildView(many, params({ stage: 'WON' }));
    expect([view.total, view.all, view.pages]).toEqual([11, 23, 2]);
    expect(view.rows.every((d) => d.stage === 'WON')).toBe(true);
  });

  it('a page past the end has no rows but the totals are still right', () => {
    const view = buildView(many, params({ page: 9 }));
    expect(view.rows).toEqual([]);
    expect([view.total, view.pages]).toEqual([23, 3]);
  });

  it('respects the page size', () => {
    expect(buildView(many, params({ limit: 25 })).rows).toHaveLength(23);
    expect(buildView(many, params({ limit: 25 })).pages).toBe(1);
  });

  it('an empty result has no pages; nothing at all gives all = 0', () => {
    expect(buildView(many, params({ search: 'zzz' }))).toMatchObject({
      total: 0,
      all: 23,
      pages: 0,
    });
    expect(buildView([], params())).toMatchObject({ total: 0, all: 0, pages: 0 });
  });
});

describe('dealsOfClient', () => {
  it('keeps only that client, newest first, the newer id winning a tie', () => {
    const of = (id: number, clientId: number, createdAt: string) =>
      deal({ id, createdAt, client: { ...deal().client, id: clientId } });
    const list = [
      of(1, 5, '2026-12-01T00:00:00.000Z'),
      of(2, 6, '2026-12-09T00:00:00.000Z'),
      of(3, 5, '2026-12-03T00:00:00.000Z'),
      of(4, 5, '2026-12-03T00:00:00.000Z'),
    ];
    expect(dealsOfClient(list, 5).map((d) => d.id)).toEqual([4, 3, 1]);
    expect(dealsOfClient(list, 7)).toEqual([]);
  });
});
