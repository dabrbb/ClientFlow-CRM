import { isUnknownOutcome } from '@/features/clients/client-form';
import { shortName } from '@/features/clients/pool-claim';
import type { RevokeNotice } from '@/features/users/invite';
import type { ActionOutcome } from '@/lib/action-runner';
import type { User } from '@/lib/api/endpoints/users';

// The logic of "Disable" and "Enable", without React.

export const accessButtonId = (userId: number) => `user-access-${userId}`;

export function accessCopy(user: Pick<User, 'name' | 'disabledAt'>) {
  const who = shortName(user.name);
  return user.disabledAt
    ? {
        title: `Enable ${who}?`,
        description:
          'They can sign in again with their old password and see the clients they have.',
        confirm: 'Enable',
        pending: 'Enabling…',
      }
    : {
        title: `Disable ${who}?`,
        description:
          'They are signed out at once and cannot sign in. Their clients and tasks stay with them until you hand them over: add another manager on the page of each client. You can enable them again.',
        confirm: 'Disable',
        pending: 'Disabling…',
      };
}

export function accessNotice(
  outcome: ActionOutcome<unknown>,
  user: Pick<User, 'name' | 'disabledAt'>,
): RevokeNotice {
  const who = shortName(user.name);
  const done = user.disabledAt ? 'enabled' : 'disabled';
  if (outcome.ok) return { tone: 'success', message: `${who} was ${done}.`, refresh: true };

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      tone: 'warning',
      message: `Could not confirm that ${who} was ${done}. The list was refreshed and shows how it is now.`,
      refresh: true,
    };
  }
  // Another admin was faster, or the user is gone: the list on screen is out of date.
  const stale = error.kind === 'conflict' || error.kind === 'not_found';
  return {
    tone: stale ? 'warning' : 'error',
    message: stale ? `${error.message}. The list was refreshed.` : error.message,
    refresh: stale,
  };
}
