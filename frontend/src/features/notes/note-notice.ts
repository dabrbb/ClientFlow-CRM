import { isUnknownOutcome } from '@/features/deals/deal-form';
import type { ActionOutcome } from '@/lib/action-runner';
import type { ApiError } from '@/lib/api/errors';

// What to tell the user after a write to the notes, and whether to read the list again. A write is
// never repeated by itself, and the server's own text is never shown for a 5xx.

export interface NoteNotice {
  /**
   * `done`: the API confirmed it. `unknown`: network, timeout or 5xx, or nothing left to delete.
   * `rejected`: the API said no, and what the user typed or chose stays on screen.
   */
  outcome: 'done' | 'unknown' | 'rejected';
  tone: 'success' | 'warning' | 'error';
  message: string;
  refresh: boolean;
}

const rejected = (message: string): NoteNotice => ({
  outcome: 'rejected',
  tone: 'error',
  message,
  refresh: false,
});

function validationText(error: ApiError): string {
  // The length rule is checked before sending, so any other rule keeps the API's words.
  return `The server did not accept the note: ${error.message}`;
}

export function addNoteNotice(outcome: ActionOutcome<unknown>): NoteNotice {
  if (outcome.ok)
    return { outcome: 'done', tone: 'success', message: 'Note added.', refresh: true };

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message:
        'Could not confirm that the note was added. The list was refreshed and your text is kept: check the list before you add it again, because the note may already be there.',
      refresh: true,
    };
  }
  if (error.kind === 'not_found') {
    return rejected(
      'This deal is no longer available to you, so the note was not added. Your text is kept.',
    );
  }
  if (error.kind === 'validation') return rejected(validationText(error));
  return rejected(error.message);
}

const NOT_YOURS = 'Only the author of a note or an administrator can change it.';

// The edit form stays open unless the change is confirmed, so the text is never lost. The list is not
// read again after a 404: that would take the form away together with the note.
export function editNoteNotice(outcome: ActionOutcome<unknown>): NoteNotice {
  if (outcome.ok)
    return { outcome: 'done', tone: 'success', message: 'Note saved.', refresh: true };

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message:
        'Could not confirm that the note was saved. Your text is kept: press Save again. Saving the same text twice is safe.',
      refresh: false,
    };
  }
  if (error.kind === 'forbidden') return rejected(NOT_YOURS);
  if (error.kind === 'not_found') {
    return rejected(
      'This note was deleted or is no longer available to you, so it was not saved. Copy your text if you need it, then press Cancel.',
    );
  }
  if (error.kind === 'validation') return rejected(validationText(error));
  return rejected(error.message);
}

// `rejected` stays in the dialog; anything else closes it. Nobody is told a note is deleted unless
// the API said so.
export function deleteNoteNotice(outcome: ActionOutcome<unknown>): NoteNotice {
  if (outcome.ok) {
    return { outcome: 'done', tone: 'success', message: 'Note deleted.', refresh: true };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message:
        'Could not confirm that the note was deleted. The list was refreshed: if the note is still there, you can delete it again.',
      refresh: true,
    };
  }
  if (error.kind === 'not_found') {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message: 'This note was already deleted or is no longer available to you.',
      refresh: true,
    };
  }
  if (error.kind === 'forbidden') return rejected(NOT_YOURS);
  return rejected(error.message);
}
