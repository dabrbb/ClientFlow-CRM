import { isUnknownOutcome } from '@/features/clients/client-form';
import { shortName } from '@/features/clients/pool-claim';
import type { ActionOutcome } from '@/lib/action-runner';

// The logic of "Restore", without React.

export interface RestoreNotice {
  /**
   * `restored`: the API said 201. `unknown`: network, timeout or 5xx. `missing` (404) and `settled`
   * (409, not archived) say the archive moved on without this request. `rejected`: the API said no.
   */
  outcome: 'restored' | 'unknown' | 'missing' | 'settled' | 'rejected';
  tone: 'success' | 'warning' | 'error';
  message: string;
  /** Show "Open client": only after a success, the one case where the client can be opened. */
  link: boolean;
  /** Read the archive again. Never repeats the POST. */
  refresh: boolean;
}

export function restoreNotice(outcome: ActionOutcome<unknown>, name: string): RestoreNotice {
  const who = shortName(name);
  if (outcome.ok) {
    return {
      outcome: 'restored',
      tone: 'success',
      message: `${who} was restored.`,
      link: true,
      refresh: true,
    };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message: `Could not confirm that ${who} was restored. The archive was refreshed; if ${who} is no longer in it, it was restored. Check before trying again.`,
      link: false,
      refresh: true,
    };
  }

  switch (error.kind) {
    case 'not_found':
      return {
        outcome: 'missing',
        tone: 'warning',
        message: `${who} was not found. The archive was refreshed.`,
        link: false,
        refresh: true,
      };
    case 'conflict':
      return {
        outcome: 'settled',
        tone: 'warning',
        message: `${who} is not archived any more; it may already have been restored. The archive was refreshed.`,
        link: false,
        refresh: true,
      };
    case 'forbidden':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'Only administrators can restore clients.',
        link: false,
        refresh: false,
      };
    case 'validation':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'The server did not accept this request.',
        link: false,
        refresh: false,
      };
    default:
      return {
        outcome: 'rejected',
        tone: 'error',
        message: error.message,
        link: false,
        refresh: false,
      };
  }
}
