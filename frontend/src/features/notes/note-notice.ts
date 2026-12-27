import { isUnknownOutcome } from '@/features/deals/deal-form';
import type { ActionOutcome } from '@/lib/action-runner';
import type { ApiError } from '@/lib/api/errors';

// What to tell the user after a write to the notes, and whether to read the list again. A write is
// never repeated by itself, and the server's own text is never shown for a 5xx.

export interface NoteNotice {
  /** `done`: the API confirmed it. `unknown`: network, timeout or 5xx. `rejected`: it said no. */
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
