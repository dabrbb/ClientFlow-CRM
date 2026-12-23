import { describe, expect, it } from 'vitest';
import {
  HIDDEN_BY_FILTERS,
  describeResult,
  type CreateResult,
} from '@/features/deals/create-deal-result';
import { DEALS_PAGE_DEFAULTS } from '@/features/deals/deals-query';
import { createDealNotice } from '@/features/deals/deal-notice';
import { ApiError } from '@/lib/api/errors';
import { deal } from '@/test/fixtures';

const created = (over: Parameters<typeof deal>[0] = {}): CreateResult => {
  const made = deal({ id: 9, title: 'Big deal', stage: 'NEW', ...over });
  return { notice: createDealNotice({ ok: true, data: made }, made.title), deal: made };
};

describe('describeResult', () => {
  it('a created deal links to itself and says nothing about filters when it is listed', () => {
    expect(describeResult(created(), DEALS_PAGE_DEFAULTS)).toEqual({
      tone: 'success',
      message: 'Big deal was created.',
      openDealId: 9,
    });
  });

  it('says the deal is hidden when the search does not match it', () => {
    const out = describeResult(created(), { ...DEALS_PAGE_DEFAULTS, search: 'zzz' });
    expect(out.message).toBe(`Big deal was created. ${HIDDEN_BY_FILTERS}`);
    expect(out.openDealId).toBe(9);
  });

  it('says the deal is hidden by the stage filter, and by the client filter', () => {
    expect(describeResult(created(), { ...DEALS_PAGE_DEFAULTS, stage: 'WON' }).message).toContain(
      HIDDEN_BY_FILTERS,
    );
    expect(
      describeResult(created({ client: { ...deal().client, id: 5 } }), {
        ...DEALS_PAGE_DEFAULTS,
        client: 6,
      }).message,
    ).toContain(HIDDEN_BY_FILTERS);
  });

  it('says nothing when the filters do match it', () => {
    const params = { ...DEALS_PAGE_DEFAULTS, search: 'BIG', stage: 'NEW' as const, client: 1 };
    expect(describeResult(created(), params).message).toBe('Big deal was created.');
  });

  it('an unknown outcome has no deal, no link, and keeps the warning', () => {
    const notice = createDealNotice(
      { ok: false, error: new ApiError({ kind: 'server', message: 'SECRET' }) },
      'Big deal',
    );
    const out = describeResult({ notice, deal: null }, { ...DEALS_PAGE_DEFAULTS, search: 'zzz' });
    expect(out.tone).toBe('warning');
    expect(out.openDealId).toBeNull();
    expect(out.message).toBe(notice.message);
    expect(out.message).not.toContain('SECRET');
    expect(out.message).not.toContain(HIDDEN_BY_FILTERS);
  });
});
