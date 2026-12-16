import type { ActionOutcome } from '@/lib/action-runner';
import { shortName } from '@/features/clients/pool-claim';
import { isUnknownOutcome } from '@/features/clients/client-form';

export interface CreateClientNotice {
  /** `created` closes the form; `unknown` and `rejected` leave it to the screen to decide. */
  outcome: 'created' | 'unknown' | 'rejected';
  /** `warning` for an unknown outcome: the client may or may not exist. */
  tone: 'success' | 'error' | 'warning';
  message: string;
  /** The pool should be loaded again: a client was added, or may have been. */
  refresh: boolean;
}

// What to tell the admin after "Create client". When the outcome is unknown (network, timeout,
// 5xx) the server's own text is never shown and no retry is offered: the client may exist already,
// and sending the form again could make a duplicate (the API does not check for one).
export function createClientNotice(
  outcome: ActionOutcome<unknown>,
  name: string,
): CreateClientNotice {
  const who = shortName(name);
  if (outcome.ok) {
    return {
      outcome: 'created',
      tone: 'success',
      message: `${who} was added to the pool.`,
      refresh: true,
    };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message: `Could not confirm that ${who} was created. The pool was refreshed; check it before sending the form again, because the client may already exist and a second submit can create a duplicate.`,
      refresh: true,
    };
  }

  switch (error.kind) {
    case 'forbidden':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'Only administrators can create clients.',
        refresh: false,
      };
    case 'validation':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'The server did not accept the data. Check the fields and try again.',
        refresh: false,
      };
    default:
      return { outcome: 'rejected', tone: 'error', message: error.message, refresh: false };
  }
}
