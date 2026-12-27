import { describe, expect, it } from 'vitest';
import { createDealNotice, updateDealNotice } from '@/features/deals/deal-notice';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const fail = (kind: ApiErrorKind, message = 'API text') => ({
  ok: false as const,
  error: new ApiError({ kind, message }),
});

describe('createDealNotice', () => {
  it('reports a created deal and asks for a refresh', () => {
    expect(createDealNotice({ ok: true, data: {} }, 'Big deal')).toEqual({
      outcome: 'done',
      tone: 'success',
      message: 'Big deal was created.',
      refresh: true,
    });
  });

  it('shortens a long title', () => {
    const notice = createDealNotice({ ok: true, data: {} }, 'x'.repeat(100));
    expect(notice.message.length).toBeLessThan(80);
  });

  it('network, timeout and 5xx are unknown: warn about a duplicate, refresh, hide the server text', () => {
    for (const kind of ['network', 'timeout', 'server'] as const) {
      const notice = createDealNotice(fail(kind, 'SECRET SERVER TEXT'), 'Big deal');
      expect(notice.outcome).toBe('unknown');
      expect(notice.tone).toBe('warning');
      expect(notice.refresh).toBe(true);
      expect(notice.message).toContain('may already exist');
      expect(notice.message).toContain('duplicate');
      expect(notice.message).not.toContain('SECRET');
      expect(notice.message).not.toMatch(/try again|retry/i);
    }
  });

  it('a 404 means the client is gone: not created, no refresh', () => {
    const notice = createDealNotice(fail('not_found'), 'Big deal');
    expect(notice).toMatchObject({ outcome: 'missing', tone: 'error', refresh: false });
    expect(notice.message).toContain('was not created');
    expect(notice.message).toContain('Choose another client.');
    const fixed = createDealNotice(fail('not_found'), 'Big deal', true);
    expect(fixed.message).toContain('was not created');
    expect(fixed.message).not.toContain('Choose another');
  });

  it('a 400 gets a generic line, other answers the API text; none refresh', () => {
    expect(createDealNotice(fail('validation', 'title must be a string'), 'x')).toMatchObject({
      outcome: 'rejected',
      refresh: false,
      message: 'The server did not accept the data. Check the fields and try again.',
    });
    expect(createDealNotice(fail('client_error', 'Too many requests'), 'x')).toMatchObject({
      outcome: 'rejected',
      message: 'Too many requests',
      refresh: false,
    });
  });

  it('a 403 gets a plain sentence, never the server text', () => {
    const notice = createDealNotice(fail('forbidden', 'SECRET Forbidden resource'), 'x');
    expect(notice).toMatchObject({
      outcome: 'rejected',
      message: 'You are not allowed to create deals.',
      refresh: false,
    });
    expect(notice.message).not.toContain('SECRET');
  });
});

describe('updateDealNotice', () => {
  it('reports a save', () => {
    expect(updateDealNotice({ ok: true, data: {} })).toEqual({
      outcome: 'done',
      tone: 'success',
      message: 'Changes saved.',
      refresh: false,
    });
  });

  it('network, timeout and 5xx: unknown, input kept, retry is safe, server text hidden', () => {
    for (const kind of ['network', 'timeout', 'server'] as const) {
      const notice = updateDealNotice(fail(kind, 'SECRET SERVER TEXT'));
      expect(notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: true });
      expect(notice.message).toContain('Your input is kept');
      expect(notice.message).toContain('Saving the same values twice is safe');
      expect(notice.message).not.toContain('SECRET');
    }
  });

  it('a 404 is "no longer available"', () => {
    expect(updateDealNotice(fail('not_found'))).toMatchObject({
      outcome: 'missing',
      refresh: false,
    });
  });

  it('a 409 shows the API text (which move was refused) and asks for a refresh', () => {
    const text = 'A WON deal cannot move to NEW: WON and LOST are final stages';
    expect(updateDealNotice(fail('conflict', text))).toEqual({
      outcome: 'conflict',
      tone: 'error',
      message: text,
      refresh: true,
    });
  });

  it('a 400 is generic, anything else shows the API text', () => {
    expect(updateDealNotice(fail('validation'))).toMatchObject({ outcome: 'rejected' });
    expect(updateDealNotice(fail('validation')).message).toContain('did not accept');
    expect(updateDealNotice(fail('forbidden', 'Nope'))).toMatchObject({
      outcome: 'rejected',
      message: 'Nope',
    });
  });
});
