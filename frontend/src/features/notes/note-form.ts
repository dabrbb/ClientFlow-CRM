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

// Seeing a note does not allow changing it. This only hides the buttons: the API is the real guard.
export const canChangeNote = (
  note: Pick<Note, 'author'>,
  user: { id: number; role: 'ADMIN' | 'MANAGER' } | null,
): boolean => user !== null && (user.role === 'ADMIN' || user.id === note.author.id);

export const hasNewText = (note: Pick<Note, 'content'>, text: string): boolean =>
  text.trim() !== note.content.trim();

// Ids of a note's buttons, so focus can return to them.
export const editButtonId = (id: number) => `edit-note-${id}`;
export const deleteButtonId = (id: number) => `delete-note-${id}`;

// Whether the note was changed after it was written.
export const wasEdited = (note: Pick<Note, 'createdAt' | 'updatedAt'>): boolean =>
  new Date(note.updatedAt).getTime() > new Date(note.createdAt).getTime();
