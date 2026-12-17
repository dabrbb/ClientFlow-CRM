import { describe, expect, it } from 'vitest';
import {
  confirmCopy,
  losesAccess,
  removeButtonId,
  removeManagerNotice,
} from '@/features/clients/remove-manager';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const fail = (kind: ApiErrorKind, message = 'SERVER TEXT') => ({
  ok: false as const,
  error: new ApiError({ kind, message }),
});

describe('losesAccess', () => {
  it('is true only for a manager who removes themselves', () => {
    expect(losesAccess('MANAGER', true)).toBe(true);
    expect(losesAccess('MANAGER', false)).toBe(false);
    expect(losesAccess('ADMIN', true)).toBe(false);
    expect(losesAccess('ADMIN', false)).toBe(false);
    expect(losesAccess(undefined, true)).toBe(false);
  });
});

it('gives each Remove button its own id', () => {
  expect(removeButtonId(7)).toBe('remove-manager-7');
});

describe('confirmCopy', () => {
  const base = { name: 'Anna Petrova', self: false, role: 'MANAGER' as const, last: false };

  it('names a colleague and what they lose', () => {
    const copy = confirmCopy(base);
    expect(copy.title).toBe('Remove Anna Petrova from this client?');
    expect(copy.description).toContain('Anna Petrova will no longer see this client');
    expect(copy.description).not.toContain('last manager');
  });

  it('warns a manager removing themselves that the client disappears', () => {
    const copy = confirmCopy({ ...base, self: true });
    expect(copy.title).toBe('Remove yourself as a manager?');
    expect(copy.description).toContain('will disappear from your list');
    expect(copy.description).toContain('unless someone adds you again');
  });

  it('tells an admin removing themselves that nothing is lost but the role', () => {
    const copy = confirmCopy({ ...base, self: true, role: 'ADMIN' });
    expect(copy.description).toContain('You stay an administrator and can still open this client');
    expect(copy.description).not.toContain('disappear');
  });

  it('says the client returns to the pool when this is the last manager', () => {
    expect(confirmCopy({ ...base, last: true }).description).toContain(
      'This is the last manager: the client will return to the pool.',
    );
    expect(confirmCopy({ ...base, self: true, last: true }).description).toContain('the pool');
  });

  it('always mentions the open tasks rule, and cuts a very long name', () => {
    expect(confirmCopy(base).description).toContain('open tasks');
    expect(confirmCopy({ ...base, name: 'N'.repeat(300) }).title.length).toBeLessThan(120);
  });
});

describe('removeManagerNotice', () => {
  it('reports a removal and asks for the list again', () => {
    expect(removeManagerNotice({ ok: true, data: undefined }, 'Anna', false)).toEqual({
      outcome: 'removed',
      tone: 'success',
      message: 'Anna was removed from this client.',
      refresh: true,
    });
  });

  it('speaks to the user when they removed themselves', () => {
    expect(removeManagerNotice({ ok: true, data: undefined }, 'Anna', true).message).toBe(
      'You were removed as a manager of this client.',
    );
  });

  it('treats network, timeout and 5xx as unknown: a warning, a refresh, never the server text', () => {
    for (const kind of ['network', 'timeout', 'server'] as const) {
      const notice = removeManagerNotice(fail(kind), 'Anna', false);
      expect(notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: true });
      expect(notice.message).toContain('Could not confirm that Anna was removed');
      expect(notice.message).toContain('check it before trying again');
      expect(notice.message).not.toContain('SERVER TEXT');
      expect(notice.message).not.toMatch(/failed|not removed|could not remove/i);
    }
  });

  it('404 closes the dialog with a notice and refreshes the list', () => {
    expect(removeManagerNotice(fail('not_found'), 'Anna', false)).toMatchObject({
      outcome: 'missing',
      tone: 'warning',
      refresh: true,
      message:
        'Anna is no longer assigned to this client, or the client is no longer available. The list was refreshed.',
    });
  });

  it('409 keeps the dialog and shows the API text as it is, without a refresh', () => {
    const text = 'This manager still has 2 open tasks on this client. Hand them to another manager';
    expect(removeManagerNotice(fail('conflict', text), 'Anna', false)).toEqual({
      outcome: 'rejected',
      tone: 'error',
      message: text,
      refresh: false,
    });
  });

  it('403 and 400 are refusals in the dialog; anything else uses the API text', () => {
    expect(removeManagerNotice(fail('forbidden'), 'A', false)).toMatchObject({
      outcome: 'rejected',
      refresh: false,
      message: 'You are not allowed to remove managers from this client.',
    });
    expect(removeManagerNotice(fail('validation'), 'A', false)).toMatchObject({
      outcome: 'rejected',
      refresh: false,
    });
    expect(removeManagerNotice(fail('unauthorized', 'Sign in again'), 'A', false).message).toBe(
      'Sign in again',
    );
  });
});
