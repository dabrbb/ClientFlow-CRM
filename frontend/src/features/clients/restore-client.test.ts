import { describe, expect, it } from 'vitest';
import { restoreNotice } from '@/features/clients/restore-client';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const fail = (kind: ApiErrorKind, message = 'SERVER TEXT') => ({
  ok: false as const,
  error: new ApiError({ kind, message }),
});

describe('restoreNotice', () => {
  it('reports a restored client with the link, and asks for the archive again', () => {
    expect(restoreNotice({ ok: true, data: undefined }, 'Acme Ltd')).toEqual({
      outcome: 'restored',
      tone: 'success',
      message: 'Acme Ltd was restored.',
      link: true,
      refresh: true,
    });
  });

  it('treats network, timeout and 5xx as unknown: a warning, a refresh, no link, never the server text', () => {
    for (const kind of ['network', 'timeout', 'server'] as const) {
      const notice = restoreNotice(fail(kind), 'Acme');
      expect(notice).toMatchObject({
        outcome: 'unknown',
        tone: 'warning',
        link: false,
        refresh: true,
      });
      expect(notice.message).toContain('Could not confirm that Acme was restored');
      expect(notice.message).toContain('no longer in it, it was restored');
      expect(notice.message).not.toContain('SERVER TEXT');
      expect(notice.message).not.toMatch(/failed|not restored|could not restore/i);
    }
  });

  it('404 and 409 refresh the archive and offer no link', () => {
    expect(restoreNotice(fail('not_found'), 'Acme')).toMatchObject({
      outcome: 'missing',
      tone: 'warning',
      link: false,
      refresh: true,
      message: 'Acme was not found. The archive was refreshed.',
    });
    expect(restoreNotice(fail('conflict'), 'Acme')).toMatchObject({
      outcome: 'settled',
      tone: 'warning',
      link: false,
      refresh: true,
      message:
        'Acme is not archived any more; it may already have been restored. The archive was refreshed.',
    });
  });

  it('403 says only administrators may restore, without a refresh', () => {
    expect(restoreNotice(fail('forbidden'), 'Acme')).toEqual({
      outcome: 'rejected',
      tone: 'error',
      message: 'Only administrators can restore clients.',
      link: false,
      refresh: false,
    });
  });

  it('400 and anything else are refusals without a refresh; the rest uses the API text', () => {
    expect(restoreNotice(fail('validation'), 'A')).toMatchObject({
      outcome: 'rejected',
      refresh: false,
      message: 'The server did not accept this request.',
    });
    expect(restoreNotice(fail('unauthorized', 'Sign in again'), 'A')).toMatchObject({
      outcome: 'rejected',
      refresh: false,
      message: 'Sign in again',
    });
  });

  it('cuts a very long name', () => {
    const notice = restoreNotice({ ok: true, data: undefined }, 'N'.repeat(300));
    expect(notice.message.length).toBeLessThan(100);
  });
});
