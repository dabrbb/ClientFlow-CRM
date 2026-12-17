import { isUnknownOutcome } from '@/features/clients/client-form';
import { shortName } from '@/features/clients/pool-claim';
import type { ActionOutcome } from '@/lib/action-runner';

// The logic of "Remove manager", without React.

// The id of a row's Remove button, so focus can return to it.
export const removeButtonId = (userId: number) => `remove-manager-${userId}`;

export type Role = 'ADMIN' | 'MANAGER';

// Only a manager who takes themselves off loses the client: an admin sees every client anyway.
export function losesAccess(role: Role | undefined, self: boolean): boolean {
  return self && role === 'MANAGER';
}

export interface RemoveCopy {
  title: string;
  description: string;
}

// What the confirmation says. It names the consequence that matters for this very removal.
export function confirmCopy(input: {
  name: string;
  self: boolean;
  role: Role | undefined;
  last: boolean;
}): RemoveCopy {
  const who = shortName(input.name);
  const lines: string[] = [];
  if (!input.self) {
    lines.push(`${who} will no longer see this client, its deals and its tasks.`);
  } else if (input.role === 'ADMIN') {
    lines.push(
      'You stay an administrator and can still open this client, but you will no longer be one of its managers.',
    );
  } else {
    lines.push(
      'The client will disappear from your list, and you will not be able to open it unless someone adds you again.',
    );
  }
  if (input.last) {
    lines.push('This is the last manager: the client will return to the pool.');
  }
  lines.push(
    'A manager with open tasks on this client cannot be removed until the tasks are handed over or closed.',
  );
  return {
    title: input.self ? 'Remove yourself as a manager?' : `Remove ${who} from this client?`,
    description: lines.join(' '),
  };
}

export interface RemoveManagerNotice {
  /**
   * `removed`: the API said 204. `unknown`: network, timeout or 5xx. `missing`: 404, nobody to
   * remove any more. `rejected`: the API said no; it stays in the dialog.
   */
  outcome: 'removed' | 'unknown' | 'missing' | 'rejected';
  tone: 'success' | 'warning' | 'error';
  message: string;
  /** Read the managers again. Never repeats the DELETE. */
  refresh: boolean;
}

export function removeManagerNotice(
  outcome: ActionOutcome<unknown>,
  name: string,
  self: boolean,
): RemoveManagerNotice {
  const who = shortName(name);
  if (outcome.ok) {
    return {
      outcome: 'removed',
      tone: 'success',
      message: self
        ? 'You were removed as a manager of this client.'
        : `${who} was removed from this client.`,
      refresh: true,
    };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message: `Could not confirm that ${who} was removed. The list of managers was refreshed; check it before trying again, because ${who} may already be removed.`,
      refresh: true,
    };
  }

  switch (error.kind) {
    case 'not_found':
      return {
        outcome: 'missing',
        tone: 'warning',
        message: `${who} is no longer assigned to this client, or the client is no longer available. The list was refreshed.`,
        refresh: true,
      };
    case 'forbidden':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'You are not allowed to remove managers from this client.',
        refresh: false,
      };
    case 'validation':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'The server did not accept this request.',
        refresh: false,
      };
    default:
      // 409 (open tasks) and anything else: the API's own words, as they are.
      return { outcome: 'rejected', tone: 'error', message: error.message, refresh: false };
  }
}
