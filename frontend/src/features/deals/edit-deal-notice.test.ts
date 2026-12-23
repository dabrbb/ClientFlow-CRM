import { describe, expect, it } from 'vitest';
import type { ActionOutcome } from '@/lib/action-runner';
import { ApiError } from '@/lib/api/errors';
import { updateDealNotice } from '@/features/deals/deal-notice';
import { reconcileNotice } from '@/features/deals/edit-deal-notice';
import { deal } from '@/test/fixtures';

const fail = (kind: ApiError['kind'], message = 'm'): ActionOutcome<never> => ({
  ok: false,
  error: new ApiError({ kind, message }),
});
const unknown = updateDealNotice(fail('network'));
const conflict = updateDealNotice(fail('conflict', 'A WON deal cannot move to NEW'));

describe('reconcileNotice', () => {
  it('keeps the base notice when no read was made', () => {
    expect(reconcileNotice(unknown, null, true)).toEqual({
      tone: 'warning',
      message: unknown.message,
    });
  });

  it('says the save went through when the read deal has the typed values', () => {
    const notice = reconcileNotice(unknown, { ok: true, data: deal() }, false);
    expect(notice.tone).toBe('success');
    expect(notice.message).toContain('already saved');
  });

  it('keeps the warning and the input when the typed values still differ', () => {
    const notice = reconcileNotice(unknown, { ok: true, data: deal() }, true);
    expect(notice.tone).toBe('warning');
    expect(notice.message).toContain(unknown.message);
    expect(notice.message).toContain('input is kept');
  });

  it('keeps the conflict text and adds the re-read', () => {
    const notice = reconcileNotice(conflict, { ok: true, data: deal() }, true);
    expect(notice.tone).toBe('error');
    expect(notice.message).toContain('A WON deal cannot move to NEW');
  });

  it('says so when the deal cannot be read again', () => {
    const notice = reconcileNotice(unknown, fail('network'), true);
    expect(notice.message).toContain('could not be read again');
  });

  it('says the deal is gone when the read is a 404', () => {
    const notice = reconcileNotice(unknown, fail('not_found'), true);
    expect(notice.tone).toBe('error');
    expect(notice.message).toContain('no longer available');
  });
});
