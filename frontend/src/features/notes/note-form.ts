import type { Note } from '@/lib/api/endpoints/notes';

// The rules of a note's text, without React. They mirror the API (NoteContentDto): it trims the text
// and takes 1 to 5000 characters, counted in UTF-16 units, so an emoji is 2.

export const NOTE_MAX = 5000;
// The counter appears only when the limit is near.
const COUNTER_FROM = 4500;

export const isBlank = (text: string): boolean => text.trim() === '';

export function noteError(text: string): string | null {
  const over = text.trim().length - NOTE_MAX;
  return over > 0 ? `The note is ${over} characters too long (the limit is ${NOTE_MAX}).` : null;
}

export function noteCounter(text: string): string | null {
  const { length } = text.trim();
  return length >= COUNTER_FROM ? `${length} / ${NOTE_MAX}` : null;
}

// Whether the note was changed after it was written.
export const wasEdited = (note: Pick<Note, 'createdAt' | 'updatedAt'>): boolean =>
  new Date(note.updatedAt).getTime() > new Date(note.createdAt).getTime();
