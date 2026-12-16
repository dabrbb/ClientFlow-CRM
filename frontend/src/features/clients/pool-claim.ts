import { getErrorMessage } from '@/lib/api/errors';
import type { ActionOutcome } from '@/lib/action-runner';
import type { PoolPage } from '@/lib/api/endpoints/pool';

export interface ClaimNotice {
  tone: 'success' | 'error';
  message: string;
  /** Show the link to My clients. */
  link: boolean;
  /** The pool should be loaded again: it is out of date, or the outcome is not known. */
  refresh: boolean;
}

const MAX_NAME = 60;

// A client name comes from users: keep it from stretching the message.
export function shortName(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > MAX_NAME ? `${trimmed.slice(0, MAX_NAME - 1)}…` : trimmed;
}

// What to tell the user after "Claim". A network failure, a timeout or a 5xx does not say whether
// the server took the client; the claim is not repeatable (a second one is a 409), so no retry is offered.
export function claimNotice(outcome: ActionOutcome<unknown>, name: string): ClaimNotice {
  const who = shortName(name);
  if (outcome.ok) {
    return { tone: 'success', message: `${who} is now yours.`, link: true, refresh: true };
  }
  const { error } = outcome;
  switch (error.kind) {
    case 'conflict':
      return {
        tone: 'error',
        message: `${who} was just taken by another manager.`,
        link: false,
        refresh: true,
      };
    case 'not_found':
      return {
        tone: 'error',
        message: `${who} is no longer available.`,
        link: false,
        refresh: true,
      };
    // A 5xx can arrive after the transaction committed (a proxy 502/503/504, a failure while the
    // response is built, a dropped connection), so like a network failure it says nothing about
    // whether the client was taken.
    case 'network':
    case 'timeout':
    case 'server':
      return {
        tone: 'error',
        message: `Could not confirm that ${who} was taken. The pool was refreshed; check`,
        link: true,
        refresh: true,
      };
    default:
      return { tone: 'error', message: getErrorMessage(error), link: false, refresh: false };
  }
}

// The page to show after a client was taken: the pool is one client smaller, so when the current
// page was the last one and had a single row it no longer exists. Going straight to the last page
// that still exists avoids a flash of "This page does not exist".
export function pageAfterClaim(meta: PoolPage['meta'], page: number): number {
  const lastPage = Math.max(1, Math.ceil((meta.total - 1) / meta.limit));
  return Math.max(1, Math.min(page, lastPage));
}
