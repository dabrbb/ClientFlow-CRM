import { describe, expect, it } from 'vitest';
import { note } from '@/test/fixtures';
import {
  canChangeNote,
  hasNewText,
  isBlank,
  NOTE_MAX,
  noteCounter,
  noteError,
  wasEdited,
} from '@/features/notes/note-form';

describe('the text of a note', () => {
  it.each(['', ' ', '\n\t  \n'])('%j is blank', (text) => expect(isBlank(text)).toBe(true));
  it('any other text is not', () => expect(isBlank(' a ')).toBe(false));

  it('takes up to 5000 characters, not counting the spaces around it', () => {
    expect(noteError('x'.repeat(NOTE_MAX))).toBeNull();
    expect(noteError(`  ${'x'.repeat(NOTE_MAX)}\n`)).toBeNull();
    expect(noteError('x'.repeat(NOTE_MAX + 3))).toMatch(/3 characters too long/);
  });

  it('counts an emoji as 2, like the API', () => {
    expect(noteError('😀'.repeat(NOTE_MAX / 2))).toBeNull();
    expect(noteError('😀'.repeat(NOTE_MAX / 2 + 1))).not.toBeNull();
  });

  it('shows the counter only near the limit', () => {
    expect(noteCounter('x'.repeat(4499))).toBeNull();
    expect(noteCounter('x'.repeat(4500))).toBe('4500 / 5000');
    expect(noteCounter('x'.repeat(5001))).toBe('5001 / 5000');
  });
});

describe('canChangeNote', () => {
  const mine = note();
  it('the author and any admin may, another manager may not', () => {
    expect(canChangeNote(mine, { id: 1, role: 'MANAGER' })).toBe(true);
    expect(canChangeNote(mine, { id: 2, role: 'MANAGER' })).toBe(false);
    expect(canChangeNote(mine, { id: 2, role: 'ADMIN' })).toBe(true);
    expect(canChangeNote(mine, null)).toBe(false);
  });
});

describe('hasNewText', () => {
  it('ignores spaces around the text but not inside it', () => {
    expect(hasNewText({ content: 'a b' }, ' a b\n')).toBe(false);
    expect(hasNewText({ content: 'a b' }, 'a\nb')).toBe(true);
  });
});

describe('wasEdited', () => {
  const createdAt = '2026-12-01T10:00:00.000Z';
  it('is false for a note as it was written', () =>
    expect(wasEdited({ createdAt, updatedAt: createdAt })).toBe(false));
  it('is true once it changed', () =>
    expect(wasEdited({ createdAt, updatedAt: '2026-12-01T10:00:01.000Z' })).toBe(true));
});
