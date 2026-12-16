import { describe, expect, it } from 'vitest';
import { MAX_PAGE } from '@/features/clients/clients-query';
import {
  POOL_PAGE_DEFAULTS,
  toPoolApiParams,
  validatePoolSearch,
} from '@/features/clients/pool-query';

describe('validatePoolSearch', () => {
  it('turns an empty URL into the defaults with both keys', () => {
    const result = validatePoolSearch({});
    expect(result).toEqual(POOL_PAGE_DEFAULTS);
    expect(Object.keys(result).sort()).toEqual(['limit', 'page']);
  });

  it('keeps valid values, as numbers or digit strings', () => {
    expect(validatePoolSearch({ page: '4', limit: 25 })).toEqual({ page: 4, limit: 25 });
    expect(validatePoolSearch({ page: MAX_PAGE, limit: '50' })).toEqual({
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
    expect(validatePoolSearch({ page }).page).toBe(1);
  });

  it.each([0, 1, 5, 11, 100, 101, '100', 'ten', '', null, 25.5, -10])(
    'limit %j falls back to 10 (only 10, 25 and 50 exist)',
    (limit) => {
      expect(validatePoolSearch({ limit }).limit).toBe(10);
    },
  );

  it('a repeated parameter uses its first value, even a bad one', () => {
    expect(validatePoolSearch({ page: ['2', '9'], limit: [25, 50] })).toEqual({
      page: 2,
      limit: 25,
    });
    expect(validatePoolSearch({ page: ['x', '3'], limit: ['7', '25'] })).toEqual({
      page: 1,
      limit: 10,
    });
  });

  it('never copies other keys, so the pool never asks for a search, status or sort', () => {
    const result = validatePoolSearch({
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
    const once = validatePoolSearch({ page: '3', limit: '50' });
    expect(validatePoolSearch({ ...once })).toEqual(once);
  });
});

describe('toPoolApiParams', () => {
  it('sends nothing for the defaults and only what differs otherwise', () => {
    expect(toPoolApiParams(POOL_PAGE_DEFAULTS)).toEqual({});
    expect(toPoolApiParams({ page: 3, limit: 25 })).toEqual({ page: 3, limit: 25 });
  });

  it('a hostile URL cannot produce a request the API would refuse', () => {
    expect(toPoolApiParams(validatePoolSearch({ page: '-5', limit: '1000', search: 'x' }))).toEqual(
      {},
    );
  });
});
