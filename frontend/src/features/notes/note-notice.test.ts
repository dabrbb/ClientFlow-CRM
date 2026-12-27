import { describe, expect, it } from 'vitest';
import { addNoteNotice } from '@/features/notes/note-notice';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const failed = (kind: ApiErrorKind, message = 'SERVER TEXT') => ({
  ok: false as const,
  error: new ApiError({ kind, message }),
});

describe('addNoteNotice', () => {
  it('confirms and reads the list again', () => {
    expect(addNoteNotice({ ok: true, data: {} })).toMatchObject({
      outcome: 'done',
      tone: 'success',
      refresh: true,
    });
  });

  it.each<ApiErrorKind>(['network', 'timeout', 'server'])(
    '%s: unknown, warns about a second note, never shows the server text',
    (kind) => {
      const result = addNoteNotice(failed(kind));
      expect(result).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: true });
      expect(result.message).toMatch(/may already be there/);
      expect(result.message).not.toContain('SERVER TEXT');
    },
  );

  it('404: the deal is gone, and nothing is read again', () => {
    const result = addNoteNotice(failed('not_found'));
    expect(result).toMatchObject({ outcome: 'rejected', refresh: false });
    expect(result.message).toMatch(/deal is no longer available/);
  });

  it('400 and anything else show what the API said', () => {
    expect(addNoteNotice(failed('validation', 'content is bad')).message).toContain(
      'content is bad',
    );
    expect(addNoteNotice(failed('client_error', 'Too many')).message).toBe('Too many');
  });
});
