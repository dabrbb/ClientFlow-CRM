import { isUnknownOutcome } from '@/features/clients/client-form';
import { shortName } from '@/features/clients/pool-claim';
import type { ActionOutcome } from '@/lib/action-runner';
import type { ClientManager } from '@/lib/api/endpoints/clients';
import type { Colleague } from '@/lib/api/endpoints/users';

// The logic of "Add manager", without React.

// Beyond this many people a name filter is worth its place on the screen.
export const SEARCH_THRESHOLD = 8;

// Who may be picked: everybody except those already assigned to this client (an admin included
// when the API lists them). The order is the API's (by name).
export function candidates(
  colleagues: readonly Colleague[],
  assigned: readonly Pick<ClientManager, 'id'>[],
): Colleague[] {
  const taken = new Set(assigned.map((manager) => manager.id));
  return colleagues.filter((colleague) => !taken.has(colleague.id));
}

// A name filter: case-insensitive, any part of the name, surrounding spaces ignored.
export function filterByName(list: readonly Colleague[], query: string): Colleague[] {
  const needle = query.trim().toLowerCase();
  return needle
    ? list.filter((colleague) => colleague.name.toLowerCase().includes(needle))
    : [...list];
}

// The chosen user counts only while they can still be chosen (the list may have changed under it).
export function validSelection(selected: number | null, list: readonly Colleague[]): number | null {
  return selected !== null && list.some((colleague) => colleague.id === selected) ? selected : null;
}

export interface AddManagerNotice {
  /** `added` ends the dialog; `unknown` ends it too (the user may or may not be assigned); `rejected` keeps it open. */
  outcome: 'added' | 'unknown' | 'rejected';
  tone: 'success' | 'warning' | 'error';
  message: string;
  /** Load the managers again: the list may have changed, or is not known. */
  refresh: boolean;
}

// What to tell the user after "Add". When the outcome is unknown (network, timeout, 5xx) the
// server's text is never shown and nothing is retried by itself: the user may already be assigned,
// and the same request sent again would be a 409 at best.
export function addManagerNotice(outcome: ActionOutcome<unknown>, name: string): AddManagerNotice {
  const who = shortName(name);
  if (outcome.ok) {
    return {
      outcome: 'added',
      tone: 'success',
      message: `${who} was added as a manager.`,
      refresh: true,
    };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message: `Could not confirm that ${who} was added. The list of managers was refreshed; check it before adding again, because ${who} may already be assigned.`,
      refresh: true,
    };
  }

  switch (error.kind) {
    case 'conflict':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: `${who} is already a manager of this client. The list was refreshed.`,
        refresh: true,
      };
    case 'not_found':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'This client or this user is no longer available. The list was refreshed.',
        refresh: true,
      };
    case 'forbidden':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'You are not allowed to add managers to this client.',
        refresh: false,
      };
    case 'validation':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'The server did not accept this request. Choose the user again.',
        refresh: false,
      };
    default:
      return { outcome: 'rejected', tone: 'error', message: error.message, refresh: false };
  }
}
