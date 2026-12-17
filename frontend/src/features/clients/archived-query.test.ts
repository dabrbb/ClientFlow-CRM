import { describe, expect, it } from 'vitest';
import { client, clientsPage } from '@/test/fixtures';
import { MAX_PAGE } from '@/features/clients/clients-query';
import {
  ARCHIVED_PAGE_DEFAULTS,
  isPastEnd,
  lastPageOf,
  toArchivedApiParams,
  validateArchivedSearch,
} from '@/features/clients/archived-query';

describe('validateArchivedSearch', () => {
  it('turns an empty URL into the defaults with both keys', () => {
    const result = validateArchivedSearch({});
    expect(result).toEqual(ARCHIVED_PAGE_DEFAULTS);
    expect(Object.keys(result).sort()).toEqual(['limit', 'page']);
  });

  it('keeps valid values, as numbers or digit strings', () => {
    expect(validateArchivedSearch({ page: '4', limit: 25 })).toEqual({ page: 4, limit: 25 });
    expect(validateArchivedSearch({ page: MAX_PAGE, limit: '50' })).toEqual({
      page: MAX_PAGE,
      limit: 50,
    });
  });

  it.each([
    0,
    -1,
    1.5,
    '2.5',
    '1e3',
    '0x2',
    ' 2',
    '-3',
    '+2',
    'abc',
    '',
    null,
    true,
    {},
    [],
    Infinity,
    MAX_PAGE + 1,
    '99999999999',
  ])('page %j falls back to 1', (page) => {
    expect(validateArchivedSearch({ page }).page).toBe(1);
  });

  it.each([0, 1, 5, 11, 100, 101, '100', 'ten', '', null, 25.5, -10])(
    'limit %j falls back to 10 (only 10, 25 and 50 exist)',
    (limit) => {
      expect(validateArchivedSearch({ limit }).limit).toBe(10);
    },
  );

  it('a repeated parameter uses its first value, even a bad one', () => {
    expect(validateArchivedSearch({ page: ['2', '9'], limit: [25, 50] })).toEqual({
      page: 2,
      limit: 25,
    });
    expect(validateArchivedSearch({ page: ['x', '3'], limit: ['7', '25'] })).toEqual({
      page: 1,
      limit: 10,
    });
  });

  it('never copies other keys, so the archive never asks for a search, status or sort', () => {
    const result = validateArchivedSearch({
      page: 2,
      search: 'x',
      status: 'LEAD',
      sort: 'name',
      order: 'asc',
      evil: 1,
    });
    expect(Object.keys(result).sort()).toEqual(['limit', 'page']);
  });

  it('is idempotent', () => {
    const once = validateArchivedSearch({ page: '3', limit: '50' });
    expect(validateArchivedSearch({ ...once })).toEqual(once);
  });
});

describe('toArchivedApiParams', () => {
  it('sends nothing for the defaults and only what differs otherwise', () => {
    expect(toArchivedApiParams(ARCHIVED_PAGE_DEFAULTS)).toEqual({});
    expect(toArchivedApiParams({ page: 3, limit: 25 })).toEqual({ page: 3, limit: 25 });
  });

  it('a hostile URL cannot produce a request the API would refuse', () => {
    expect(
      toArchivedApiParams(validateArchivedSearch({ page: '-5', limit: '1000', search: 'x' })),
    ).toEqual({});
  });
});

describe('isPastEnd', () => {
  it('is true only for an empty page of a non-empty archive', () => {
    expect(isPastEnd(clientsPage([], { page: 2, limit: 10, total: 10 }))).toBe(true);
    expect(isPastEnd(clientsPage([client()], { page: 2, limit: 10, total: 11 }))).toBe(false);
    expect(isPastEnd(clientsPage([], { page: 1, total: 0 }))).toBe(false);
    expect(isPastEnd(null)).toBe(false);
  });
});

describe('lastPageOf', () => {
  it('is the last page that exists, and 1 for an empty archive', () => {
    expect(lastPageOf(clientsPage([], { page: 2, limit: 10, total: 10 }).meta)).toBe(1);
    expect(lastPageOf(clientsPage([], { page: 9, limit: 10, total: 53 }).meta)).toBe(6);
    expect(lastPageOf(clientsPage([], { page: 1, total: 0 }).meta)).toBe(1);
  });
});
