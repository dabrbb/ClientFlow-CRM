import { describe, expect, it } from 'vitest';
import { claimNotice, pageAfterClaim } from '@/features/clients/pool-claim';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';
import { poolPage } from '@/test/fixtures';

const fail = (kind: ApiErrorKind, message = 'api text', status?: number) => ({
  ok: false as const,
  error: new ApiError({ kind, status, message }),
});

describe('claimNotice', () => {
  it('201: success, with the link, and the pool is reloaded', () => {
    expect(claimNotice({ ok: true, data: {} }, 'Acme Ltd')).toEqual({
      tone: 'success',
      message: 'Acme Ltd is now yours.',
      link: true,
      refresh: true,
    });
  });

  it('409: taken by someone else, reload', () => {
    expect(claimNotice(fail('conflict', 'x', 409), 'Acme')).toEqual({
      tone: 'error',
      message: 'Acme was just taken by another manager.',
      link: false,
      refresh: true,
    });
  });

  it('404: no longer available, reload', () => {
    expect(claimNotice(fail('not_found', 'x', 404), 'Acme')).toEqual({
      tone: 'error',
      message: 'Acme is no longer available.',
      link: false,
      refresh: true,
    });
  });

  it.each([
    ['network', undefined],
    ['timeout', undefined],
    ['server', 500],
    ['server', 502],
    ['server', 503],
    ['server', 504],
  ] as const)(
    '%s (%s): outcome unknown, reload, points to My clients, never offers a retry',
    (kind, status) => {
      const notice = claimNotice(fail(kind, 'api text', status), 'Acme');
      expect(notice.tone).toBe('error');
      expect(notice.refresh).toBe(true);
      expect(notice.link).toBe(true);
      expect(notice.message).toBe(
        'Could not confirm that Acme was taken. The pool was refreshed; check',
      );
      expect(notice.message.toLowerCase()).not.toMatch(/try again|retry|could not take/);
    },
  );

  it('a 5xx never shows the server text or claims the client was not taken', () => {
    const notice = claimNotice(fail('server', 'SQL error near x', 500), 'Acme');
    expect(notice.message).not.toContain('SQL');
    expect(notice.message).not.toMatch(/not taken|failed/i);
  });

  it.each([
    'validation',
    'forbidden',
    'unauthorized',
    'client_error',
    'unknown',
    'canceled',
  ] as const)('%s: shows the API text, no reload', (kind) => {
    expect(claimNotice(fail(kind, 'The API said no'), 'Acme')).toEqual({
      tone: 'error',
      message: 'The API said no',
      link: false,
      refresh: false,
    });
  });

  it('trims the name and shortens a very long one', () => {
    expect(claimNotice({ ok: true, data: 1 }, '  Acme  ').message).toBe('Acme is now yours.');
    const long = claimNotice({ ok: true, data: 1 }, 'x'.repeat(200)).message;
    expect(long).toBe(`${'x'.repeat(59)}… is now yours.`);
  });

  it('keeps hostile text as plain text (the view escapes it)', () => {
    expect(claimNotice({ ok: true, data: 1 }, '<b>x</b>').message).toBe('<b>x</b> is now yours.');
  });
});

describe('pageAfterClaim', () => {
  const meta = (page: number, total: number, limit = 10) =>
    poolPage([], { page, total, limit }).meta;

  it('keeps the page while it still exists', () => {
    expect(pageAfterClaim(meta(1, 23), 1)).toBe(1);
    expect(pageAfterClaim(meta(2, 23), 2)).toBe(2);
    expect(pageAfterClaim(meta(3, 23), 3)).toBe(3); // 22 left: 3 pages
    expect(pageAfterClaim(meta(2, 25), 2)).toBe(2);
  });

  it('the only row of the last page was taken: go to the previous page', () => {
    expect(pageAfterClaim(meta(3, 21), 3)).toBe(2);
    expect(pageAfterClaim(meta(2, 11), 2)).toBe(1);
    expect(pageAfterClaim(meta(6, 51, 10), 6)).toBe(5);
  });

  it('exact multiples of the page size', () => {
    expect(pageAfterClaim(meta(2, 20), 2)).toBe(2); // 19 left, still 2 pages
    expect(pageAfterClaim(meta(3, 21, 10), 3)).toBe(2);
    expect(pageAfterClaim(meta(2, 11, 10), 2)).toBe(1);
  });

  it('a middle page stays, even when it was the only row of a shorter pool', () => {
    expect(pageAfterClaim(meta(1, 11), 1)).toBe(1);
  });

  it('the last client of the pool: page 1 (the empty message shows)', () => {
    expect(pageAfterClaim(meta(1, 1), 1)).toBe(1);
    expect(pageAfterClaim(meta(2, 1), 2)).toBe(1);
  });

  it('a page beyond the end (stale URL) is pulled back to the last one', () => {
    expect(pageAfterClaim(meta(1, 23), 9)).toBe(3);
  });

  it('works for other page sizes', () => {
    expect(pageAfterClaim(meta(2, 26, 25), 2)).toBe(1);
    expect(pageAfterClaim(meta(2, 27, 25), 2)).toBe(2);
  });

  it('never returns less than 1, also for odd input', () => {
    expect(pageAfterClaim(meta(1, 0), 1)).toBe(1);
    expect(pageAfterClaim(meta(1, 0), 0)).toBe(1);
  });
});
