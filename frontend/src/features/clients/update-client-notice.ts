import type { ActionOutcome } from '@/lib/action-runner';
import { isUnknownOutcome } from '@/features/clients/client-form';

export interface UpdateClientNotice {
  /** `saved` ends editing; `unknown` and `rejected` keep the form open with the input intact. */
  outcome: 'saved' | 'unknown' | 'rejected';
  tone: 'success' | 'warning' | 'error';
  message: string;
}

// What to tell the user after "Save". Saving is a PATCH of the same values, so trying again after
// an unknown outcome (network, timeout, 5xx) is safe: the text says so and keeps the input.
export function updateClientNotice(outcome: ActionOutcome<unknown>): UpdateClientNotice {
  if (outcome.ok) return { outcome: 'saved', tone: 'success', message: 'Changes saved.' };

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message:
        'Could not confirm that the changes were saved. Your input is kept: check the connection and press Save again. Saving the same values twice is safe.',
    };
  }

  switch (error.kind) {
    case 'forbidden':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'You are not allowed to change this client.',
      };
    case 'not_found':
      return {
        outcome: 'rejected',
        tone: 'error',
        message:
          'This client is no longer available to you, so the changes were not saved. Cancel to leave the form.',
      };
    case 'validation':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'The server did not accept the data. Check the fields and try again.',
      };
    default:
      return { outcome: 'rejected', tone: 'error', message: error.message };
  }
}
