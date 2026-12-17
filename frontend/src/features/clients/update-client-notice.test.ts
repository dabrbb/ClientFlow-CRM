import { describe, expect, it } from 'vitest';
import { updateClientNotice } from '@/features/clients/update-client-notice';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const fail = (kind: ApiErrorKind, message = 'API text') => ({
  ok: false as const,
  error: new ApiError({ kind, message }),
});

describe('updateClientNotice', () => {
  it('reports a save', () => {
    expect(updateClientNotice({ ok: true, data: {} })).toEqual({
      outcome: 'saved',
      tone: 'success',
      message: 'Changes saved.',
    });
  });

  it('treats network, timeout and 5xx as an unknown outcome, never showing the server text', () => {
    for (const kind of ['network', 'timeout', 'server'] as const) {
      const notice = updateClientNotice(fail(kind, 'SECRET SERVER TEXT'));
      expect(notice.outcome).toBe('unknown');
      expect(notice.tone).toBe('warning');
      expect(notice.message).toContain('Your input is kept');
      expect(notice.message).toContain('Saving the same values twice is safe');
      expect(notice.message).not.toContain('SECRET');
    }
  });

  it('explains 403, 404 and 400 in its own words, and keeps the form open for all of them', () => {
    expect(updateClientNotice(fail('forbidden')).message).toBe(
      'You are not allowed to change this client.',
    );
    expect(updateClientNotice(fail('not_found')).message).toMatch(/no longer available/);
    expect(updateClientNotice(fail('validation')).message).toMatch(/did not accept the data/);
    for (const kind of ['forbidden', 'not_found', 'validation'] as const) {
      expect(updateClientNotice(fail(kind)).outcome).toBe('rejected');
    }
  });

  it('shows the API text for anything else', () => {
    const notice = updateClientNotice(fail('conflict', 'Conflict text'));
    expect(notice).toMatchObject({ outcome: 'rejected', tone: 'error', message: 'Conflict text' });
  });
});
