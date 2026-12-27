import { describe, expect, it } from 'vitest';
import { addNoteNotice, deleteNoteNotice, editNoteNotice } from '@/features/notes/note-notice';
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

describe('editNoteNotice', () => {
  it('confirms', () =>
    expect(editNoteNotice({ ok: true, data: {} })).toMatchObject({ outcome: 'done' }));

  it.each<ApiErrorKind>(['network', 'timeout', 'server'])(
    '%s: unknown, saving again is safe, the server text is hidden',
    (kind) => {
      const result = editNoteNotice(failed(kind));
      expect(result.outcome).toBe('unknown');
      expect(result.message).toMatch(/twice is safe/);
      expect(result.message).not.toContain('SERVER TEXT');
    },
  );

  it('403 and 404 keep the text and do not read the list', () => {
    expect(editNoteNotice(failed('forbidden')).message).toMatch(/Only the author/);
    const gone = editNoteNotice(failed('not_found'));
    expect(gone).toMatchObject({ outcome: 'rejected', refresh: false });
    expect(gone.message).toMatch(/Copy your text/);
  });
});

describe('deleteNoteNotice', () => {
  it('confirms only a real success', () => {
    expect(deleteNoteNotice({ ok: true, data: undefined }).message).toBe('Note deleted.');
    for (const kind of ['network', 'timeout', 'server', 'not_found'] as const) {
      const result = deleteNoteNotice(failed(kind));
      expect(result).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: true });
      expect(result.message).not.toBe('Note deleted.');
      expect(result.message).not.toContain('SERVER TEXT');
    }
  });

  it('403 stays in the dialog', () => {
    expect(deleteNoteNotice(failed('forbidden'))).toMatchObject({
      outcome: 'rejected',
      refresh: false,
    });
  });
});
