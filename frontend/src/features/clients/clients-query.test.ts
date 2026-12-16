import { describe, expect, it } from 'vitest';
import {
  CLIENTS_PAGE_DEFAULTS,
  MAX_PAGE,
  canClearFilters,
  cleared,
  describeRange,
  hasFilters,
  sortToggle,
  toApiParams,
  validateClientsSearch,
  withLimit,
  withSearch,
  withStatus,
  type ClientsPageParams,
} from '@/features/clients/clients-query';

const KEYS = ['limit', 'order', 'page', 'search', 'sort', 'status'];

describe('validateClientsSearch', () => {
  it('turns an empty URL into the defaults, with every key present', () => {
    const result = validateClientsSearch({});
    expect(result).toEqual(CLIENTS_PAGE_DEFAULTS);
    expect(Object.keys(result).sort()).toEqual(KEYS);
    expect('status' in result).toBe(true);
  });

  it('keeps valid values (numbers or digit strings)', () => {
    expect(
      validateClientsSearch({
        page: '3',
        limit: 25,
        search: 'acme',
        status: 'LEAD',
        sort: 'name',
        order: 'asc',
      }),
    ).toEqual({ page: 3, limit: 25, search: 'acme', status: 'LEAD', sort: 'name', order: 'asc' });
  });

  it.each([
    ['abc'],
    ['2.5'],
    ['1e3'],
    ['0x2'],
    [' 2'],
    ['2 '],
    ['-1'],
    ['+2'],
    [''],
    ['0'],
    [0],
    [-3],
    [1.5],
    [Number.NaN],
    [Infinity],
    [Number.MAX_SAFE_INTEGER + 2],
    [MAX_PAGE + 1],
    [null],
    [true],
    [{}],
    [[]],
  ])('page %j falls back to 1', (page) => {
    expect(validateClientsSearch({ page }).page).toBe(1);
  });

  it('accepts the largest allowed page and refuses an absurd one', () => {
    expect(validateClientsSearch({ page: MAX_PAGE }).page).toBe(MAX_PAGE);
    expect(validateClientsSearch({ page: '99999999999' }).page).toBe(1);
  });

  it.each([10, 25, 50, '10', '25', '50'])('limit %j is allowed', (limit) => {
    expect(validateClientsSearch({ limit }).limit).toBe(Number(limit));
  });

  it.each([0, 1, 5, 11, 20, 100, 101, -10, '100', 'ten', '', '10.0', null, 25.5])(
    'limit %j falls back to 10 (only 10, 25 and 50 exist)',
    (limit) => {
      expect(validateClientsSearch({ limit }).limit).toBe(10);
    },
  );

  it('status must be an exact enum value', () => {
    for (const status of ['LEAD', 'ACTIVE', 'INACTIVE', 'LOST']) {
      expect(validateClientsSearch({ status }).status).toBe(status);
    }
    for (const status of ['active', 'Lead', 'ARCHIVED', '', ' ACTIVE', 5, null, {}, ['nope']]) {
      expect(validateClientsSearch({ status }).status).toBeUndefined();
    }
  });

  it('sort and order accept only their values', () => {
    expect(validateClientsSearch({ sort: 'createdAt', order: 'desc' })).toMatchObject({
      sort: 'createdAt',
      order: 'desc',
    });
    for (const bad of ['email', 'status', 'NAME', 'id', '', 5, null]) {
      expect(validateClientsSearch({ sort: bad }).sort).toBe('createdAt');
    }
    for (const bad of ['ASC', 'up', 'down', '', 1, null]) {
      expect(validateClientsSearch({ order: bad }).order).toBe('desc');
    }
  });

  it('search is a string: numbers and booleans from a parsing router become text, the rest is empty', () => {
    expect(validateClientsSearch({ search: 'Zoë & Co' }).search).toBe('Zoë & Co');
    expect(validateClientsSearch({ search: 12345 }).search).toBe('12345');
    expect(validateClientsSearch({ search: true }).search).toBe('true');
    for (const bad of [null, undefined, {}, [], [[]]]) {
      expect(validateClientsSearch({ search: bad }).search).toBe('');
    }
  });

  it('a repeated parameter (an array) uses its first value', () => {
    expect(
      validateClientsSearch({
        page: ['2', '9'],
        limit: [25, 50],
        search: ['first', 'second'],
        status: ['LOST', 'LEAD'],
        sort: ['name', 'createdAt'],
        order: ['asc', 'desc'],
      }),
    ).toEqual({ page: 2, limit: 25, search: 'first', status: 'LOST', sort: 'name', order: 'asc' });
  });

  it('a repeated parameter whose first value is bad falls back, it does not look further', () => {
    expect(validateClientsSearch({ page: ['x', '3'], status: ['bad', 'LEAD'] })).toMatchObject({
      page: 1,
      status: undefined,
    });
  });

  it('ignores unknown keys and never copies them', () => {
    const result = validateClientsSearch({
      page: 2,
      managerId: 5,
      evil: '<script>',
      redirect: '//x',
    });
    expect(Object.keys(result).sort()).toEqual(KEYS);
  });

  it('is idempotent: validating its own output changes nothing', () => {
    const once = validateClientsSearch({ page: '4', limit: '50', search: ' x ', status: 'LOST' });
    expect(validateClientsSearch({ ...once })).toEqual(once);
  });

  it('keeps the search text as typed (trimming belongs to the request)', () => {
    expect(validateClientsSearch({ search: '  acme  ' }).search).toBe('  acme  ');
  });
});

describe('toApiParams', () => {
  const base: ClientsPageParams = { ...CLIENTS_PAGE_DEFAULTS };

  it('sends nothing for the defaults', () => {
    expect(toApiParams(base)).toEqual({});
  });

  it('sends only what differs from the defaults', () => {
    expect(
      toApiParams({ ...base, page: 3, limit: 25, status: 'ACTIVE', sort: 'name', order: 'asc' }),
    ).toEqual({ page: 3, limit: 25, status: 'ACTIVE', sort: 'name', order: 'asc' });
  });

  it('trims the search and drops a blank one', () => {
    expect(toApiParams({ ...base, search: '  acme  ' })).toEqual({ search: 'acme' });
    expect(toApiParams({ ...base, search: '' })).toEqual({});
    expect(toApiParams({ ...base, search: '   \t\n ' })).toEqual({});
  });

  it('keeps inner spaces and special characters of the search', () => {
    expect(toApiParams({ ...base, search: ' a  b & c ' }).search).toBe('a  b & c');
  });

  it('sort name with the default direction still sends sort (only the direction is default)', () => {
    expect(toApiParams({ ...base, sort: 'name' })).toEqual({ sort: 'name' });
    expect(toApiParams({ ...base, order: 'asc' })).toEqual({ order: 'asc' });
  });

  it('never produces a key with an undefined value', () => {
    const result = toApiParams({ ...base, search: '  ', status: undefined });
    expect(Object.keys(result)).toEqual([]);
  });

  it('never produces a parameter the API would refuse, whatever the URL held', () => {
    const hostile = validateClientsSearch({
      page: '-5',
      limit: '1000',
      status: 'nope',
      sort: 'email',
      order: 'sideways',
    });
    expect(toApiParams(hostile)).toEqual({});
  });
});

describe('describeRange', () => {
  it('describes a full first page', () => {
    expect(describeRange({ page: 1, limit: 10, total: 53 })).toEqual({
      from: 1,
      to: 10,
      total: 53,
      text: '1–10 of 53',
    });
  });

  it('describes a middle page and the short last page', () => {
    expect(describeRange({ page: 3, limit: 10, total: 53 }).text).toBe('21–30 of 53');
    expect(describeRange({ page: 6, limit: 10, total: 53 }).text).toBe('51–53 of 53');
  });

  it('describes exactly one row on the last page without a range', () => {
    expect(describeRange({ page: 2, limit: 10, total: 11 }).text).toBe('11 of 11');
    expect(describeRange({ page: 1, limit: 10, total: 1 }).text).toBe('1 of 1');
  });

  it('describes a list that fits one page', () => {
    expect(describeRange({ page: 1, limit: 25, total: 7 }).text).toBe('1–7 of 7');
  });

  it('describes an empty list and a page beyond the end', () => {
    expect(describeRange({ page: 1, limit: 10, total: 0 })).toEqual({
      from: 0,
      to: 0,
      total: 0,
      text: '0 of 0',
    });
    expect(describeRange({ page: 99, limit: 10, total: 53 })).toMatchObject({
      from: 0,
      to: 0,
      text: '0 of 53',
    });
  });

  it('a total that is an exact multiple of the page size', () => {
    expect(describeRange({ page: 5, limit: 10, total: 50 }).text).toBe('41–50 of 50');
    expect(describeRange({ page: 6, limit: 10, total: 50 }).text).toBe('0 of 50');
  });

  it('uses thousands separators', () => {
    expect(describeRange({ page: 2, limit: 50, total: 12345 }).text).toBe('51–100 of 12,345');
  });
});

describe('sortToggle', () => {
  it('flips the direction of the active column', () => {
    expect(sortToggle({ sort: 'name', order: 'asc' }, 'name')).toEqual({
      sort: 'name',
      order: 'desc',
    });
    expect(sortToggle({ sort: 'name', order: 'desc' }, 'name')).toEqual({
      sort: 'name',
      order: 'asc',
    });
    expect(sortToggle({ sort: 'createdAt', order: 'desc' }, 'createdAt')).toEqual({
      sort: 'createdAt',
      order: 'asc',
    });
  });

  it('switching column starts in its natural direction, whatever the old direction was', () => {
    expect(sortToggle({ sort: 'createdAt', order: 'desc' }, 'name')).toEqual({
      sort: 'name',
      order: 'asc',
    });
    expect(sortToggle({ sort: 'createdAt', order: 'asc' }, 'name')).toEqual({
      sort: 'name',
      order: 'asc',
    });
    expect(sortToggle({ sort: 'name', order: 'asc' }, 'createdAt')).toEqual({
      sort: 'createdAt',
      order: 'desc',
    });
    expect(sortToggle({ sort: 'name', order: 'desc' }, 'createdAt')).toEqual({
      sort: 'createdAt',
      order: 'desc',
    });
  });

  it('does not change what it was given', () => {
    const current = { sort: 'name', order: 'asc' } as const;
    sortToggle(current, 'name');
    expect(current).toEqual({ sort: 'name', order: 'asc' });
  });
});

describe('how the controls change the page state', () => {
  const state: ClientsPageParams = {
    page: 4,
    limit: 25,
    search: 'acme',
    status: 'LEAD',
    sort: 'name',
    order: 'asc',
  };

  it('a new search goes back to page 1, is trimmed, and keeps everything else', () => {
    expect(withSearch(state, '  zoe  ')).toEqual({ ...state, search: 'zoe', page: 1 });
    expect(withSearch(state, '   ').search).toBe('');
  });

  it('a new status goes back to page 1; undefined means all statuses', () => {
    expect(withStatus(state, 'LOST')).toEqual({ ...state, status: 'LOST', page: 1 });
    expect(withStatus(state, undefined)).toEqual({ ...state, status: undefined, page: 1 });
  });

  it('a new page size goes back to page 1', () => {
    expect(withLimit(state, 50)).toEqual({ ...state, limit: 50, page: 1 });
  });

  it('clear resets search, status, page size and page, and keeps the sort', () => {
    expect(cleared(state)).toEqual({
      page: 1,
      limit: 10,
      search: '',
      status: undefined,
      sort: 'name',
      order: 'asc',
    });
  });

  it('none of them changes the sort', () => {
    for (const next of [
      withSearch(state, 'x'),
      withStatus(state, 'LOST'),
      withLimit(state, 10),
      cleared(state),
    ]) {
      expect(next.sort).toBe('name');
      expect(next.order).toBe('asc');
    }
  });

  it('the defaults leave the request empty after Clear', () => {
    expect(toApiParams({ ...cleared(state), sort: 'createdAt', order: 'desc' })).toEqual({});
  });

  it('hasFilters: a search or a status, but not a blank search or a page size', () => {
    expect(hasFilters({ search: '', status: undefined })).toBe(false);
    expect(hasFilters({ search: '   ', status: undefined })).toBe(false);
    expect(hasFilters({ search: 'a', status: undefined })).toBe(true);
    expect(hasFilters({ search: '', status: 'LOST' })).toBe(true);
  });

  it('canClearFilters: also true for a non-default page size, false when all is default', () => {
    expect(canClearFilters({ search: '', status: undefined, limit: 10 })).toBe(false);
    expect(canClearFilters({ search: '  ', status: undefined, limit: 10 })).toBe(false);
    expect(canClearFilters({ search: '', status: undefined, limit: 25 })).toBe(true);
    expect(canClearFilters({ search: 'a', status: undefined, limit: 10 })).toBe(true);
    expect(canClearFilters({ search: '', status: 'LEAD', limit: 10 })).toBe(true);
  });
});
