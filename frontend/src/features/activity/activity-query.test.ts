import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_PAGE_DEFAULTS,
  dayAfter,
  hasFilters,
  toActivityQuery,
  validateActivitySearch,
} from '@/features/activity/activity-query';

describe('validateActivitySearch', () => {
  it('keeps valid values and gives every key', () => {
    const good = {
      page: 2,
      limit: 50,
      user: 7,
      action: 'CHANGE_STAGE',
      entity: 'Deal',
      from: '2026-12-01',
      to: '2026-12-31',
    };
    expect(validateActivitySearch(good)).toEqual(good);
    expect(validateActivitySearch({})).toEqual(ACTIVITY_PAGE_DEFAULTS);
  });
  it('drops everything the API would answer with a 400', () => {
    expect(
      validateActivitySearch({
        page: '0',
        limit: 10,
        user: 2_147_483_648,
        action: 'LOGIN',
        entity: 'Invoice',
        from: '2026-02-30',
        to: 'yesterday',
      }),
    ).toEqual(ACTIVITY_PAGE_DEFAULTS);
  });
});

describe('toActivityQuery', () => {
  it('sends the last day as the start of the next one', () => {
    expect(
      toActivityQuery({ ...ACTIVITY_PAGE_DEFAULTS, user: 7, from: '2026-12-31', to: '2026-12-31' }),
    ).toEqual({
      page: 1,
      limit: 20,
      userId: 7,
      createdAfter: '2026-12-31',
      createdBefore: '2027-01-01',
    });
  });
  it('leaves out what is not asked', () => {
    expect(toActivityQuery(ACTIVITY_PAGE_DEFAULTS)).toEqual({ page: 1, limit: 20 });
  });
  it('dayAfter: leap days, and the last day there is', () => {
    expect(dayAfter('2028-02-28')).toBe('2028-02-29');
    expect(dayAfter('2027-02-28')).toBe('2027-03-01');
    expect(dayAfter('9999-12-31')).toBeUndefined();
  });
});

it('hasFilters does not count the page and its size', () => {
  expect(hasFilters({ ...ACTIVITY_PAGE_DEFAULTS, page: 3, limit: 50 })).toBe(false);
  expect(hasFilters({ ...ACTIVITY_PAGE_DEFAULTS, to: '2026-12-31' })).toBe(true);
  expect(hasFilters({ ...ACTIVITY_PAGE_DEFAULTS, user: 1 })).toBe(true);
});
