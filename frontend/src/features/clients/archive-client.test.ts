import { describe, expect, it } from 'vitest';
import {
  archiveCopy,
  archiveNotice,
  uncertainMessage,
  verifyArchive,
} from '@/features/clients/archive-client';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';
import { client } from '@/test/fixtures';

const fail = (kind: ApiErrorKind, message = 'SERVER TEXT') => ({
  ok: false as const,
  error: new ApiError({ kind, message }),
});

describe('archiveCopy', () => {
  it('names the client and says it is hidden, not deleted, with open tasks kept', () => {
    const copy = archiveCopy('Acme Ltd');
    expect(copy.title).toBe('Archive Acme Ltd?');
    expect(copy.description).toContain('Acme Ltd and everything attached to it');
    for (const word of ['managers', 'deals', 'tasks', 'notes']) {
      expect(copy.description).toContain(word);
    }
    expect(copy.description).toContain('administrators included');
    expect(copy.description).toContain('until the client is restored');
    expect(copy.description).toContain('Nothing is deleted');
    expect(copy.description).toContain('Open tasks are kept and appear again after a restore');
  });

  it('cuts a very long name', () => {
    expect(archiveCopy('N'.repeat(300)).title.length).toBeLessThan(100);
  });
});

describe('archiveNotice', () => {
  it('204 is archived', () => {
    expect(archiveNotice({ ok: true, data: undefined }, 'Acme')).toEqual({
      outcome: 'archived',
      tone: 'success',
      message: 'Acme was archived.',
    });
  });

  it('network, timeout and 5xx are unknown, and never show the server text', () => {
    for (const kind of ['network', 'timeout', 'server'] as const) {
      const notice = archiveNotice(fail(kind), 'Acme');
      expect(notice.outcome).toBe('unknown');
      expect(notice.message).not.toContain('SERVER TEXT');
    }
  });

  it('404 is gone and does not pretend to be a success', () => {
    const notice = archiveNotice(fail('not_found'), 'Acme');
    expect(notice.outcome).toBe('gone');
    expect(notice.tone).toBe('error');
    expect(notice.message).toContain('no longer available');
    expect(notice.message).not.toMatch(/was archived\./);
  });

  it('403 and 400 are refusals that stay in the dialog; the rest uses the API text', () => {
    expect(archiveNotice(fail('forbidden'), 'A')).toMatchObject({
      outcome: 'rejected',
      message: 'Only administrators can archive clients.',
    });
    expect(archiveNotice(fail('validation'), 'A')).toMatchObject({
      outcome: 'rejected',
      message: 'The server did not accept this request.',
    });
    expect(archiveNotice(fail('unauthorized', 'Sign in again'), 'A')).toMatchObject({
      outcome: 'rejected',
      message: 'Sign in again',
    });
  });
});

describe('verifyArchive', () => {
  it('a 404 read means the client was archived', () => {
    expect(verifyArchive(fail('not_found'))).toEqual({ kind: 'archived' });
  });

  it('a read that returns the client means it is still active, with the fresh data', () => {
    const fresh = client({ id: 5, name: 'Fresh' });
    expect(verifyArchive({ ok: true, data: fresh })).toEqual({ kind: 'active', client: fresh });
  });

  it('any other failure of the read leaves it unverified', () => {
    for (const kind of ['network', 'timeout', 'server', 'forbidden', 'unauthorized'] as const) {
      expect(verifyArchive(fail(kind))).toEqual({ kind: 'unverified' });
    }
  });
});

describe('uncertainMessage', () => {
  it('says the client is still active when the read found it', () => {
    const text = uncertainMessage({ kind: 'active', client: client() }, 'Acme');
    expect(text).toContain('Could not confirm that Acme was archived');
    expect(text).toContain('still active');
    expect(text).toContain('check before trying again');
  });

  it('points to the archive when nothing could be verified', () => {
    const text = uncertainMessage({ kind: 'unverified' }, 'Acme');
    expect(text).toContain('Could not confirm whether Acme was archived');
    expect(text).toContain('Check the archive');
    expect(text).not.toMatch(/failed|not archived/i);
  });
});
