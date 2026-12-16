import { describe, expect, it } from 'vitest';
import { createClientNotice } from '@/features/clients/create-client-notice';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const fail = (kind: ApiErrorKind, message = 'SECRET server text', status?: number) => ({
  ok: false as const,
  error: new ApiError({ kind, status, message }),
});

describe('createClientNotice', () => {
  it('201: success, the pool is reloaded', () => {
    expect(createClientNotice({ ok: true, data: {} }, 'Acme Ltd')).toEqual({
      outcome: 'created',
      tone: 'success',
      message: 'Acme Ltd was added to the pool.',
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
    '%s %s: outcome unknown, pool reloaded, duplicate warning, no retry offer',
    (kind, status) => {
      const notice = createClientNotice(fail(kind, 'SECRET server text', status), 'Acme');
      expect(notice.outcome).toBe('unknown');
      expect(notice.tone).toBe('warning');
      expect(notice.refresh).toBe(true);
      expect(notice.message).toContain('Could not confirm that Acme was created.');
      expect(notice.message).toContain('The pool was refreshed');
      expect(notice.message).toContain('may already exist');
      expect(notice.message).toContain('duplicate');
      expect(notice.message.toLowerCase()).not.toMatch(/try again|retry/);
    },
  );

  it('never shows the server text on an unknown outcome', () => {
    for (const kind of ['network', 'timeout', 'server'] as const) {
      expect(createClientNotice(fail(kind), 'Acme').message).not.toContain('SECRET');
    }
  });

  it('403: only administrators, no reload', () => {
    expect(createClientNotice(fail('forbidden', 'x', 403), 'Acme')).toEqual({
      outcome: 'rejected',
      tone: 'error',
      message: 'Only administrators can create clients.',
      refresh: false,
    });
  });

  it('400: a generic line (the fields show the details), no reload', () => {
    const notice = createClientNotice(fail('validation', 'SECRET', 400), 'Acme');
    expect(notice.outcome).toBe('rejected');
    expect(notice.refresh).toBe(false);
    expect(notice.message).toBe(
      'The server did not accept the data. Check the fields and try again.',
    );
  });

  it.each([
    'unauthorized',
    'client_error',
    'unknown',
    'canceled',
    'not_found',
    'conflict',
  ] as const)('%s: the API text, rejected, no reload', (kind) => {
    expect(createClientNotice(fail(kind, 'The API said no'), 'Acme')).toEqual({
      outcome: 'rejected',
      tone: 'error',
      message: 'The API said no',
      refresh: false,
    });
  });

  it('trims and shortens the name', () => {
    expect(createClientNotice({ ok: true, data: 1 }, '  Acme  ').message).toBe(
      'Acme was added to the pool.',
    );
    expect(createClientNotice({ ok: true, data: 1 }, 'x'.repeat(200)).message).toBe(
      `${'x'.repeat(59)}… was added to the pool.`,
    );
  });

  it('keeps hostile text as plain text (the view escapes it)', () => {
    expect(createClientNotice({ ok: true, data: 1 }, '<b>x</b>').message).toBe(
      '<b>x</b> was added to the pool.',
    );
  });
});
