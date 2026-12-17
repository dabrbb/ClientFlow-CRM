import { isUnknownOutcome } from '@/features/clients/client-form';
import { shortName } from '@/features/clients/pool-claim';
import type { ActionOutcome } from '@/lib/action-runner';
import type { Client } from '@/lib/api/endpoints/clients';
import { isApiError } from '@/lib/api/errors';

// The logic of "Archive", without React.

export interface ArchiveCopy {
  title: string;
  description: string;
}

// What the confirmation says. Archiving hides, it does not delete: the text says both.
export function archiveCopy(name: string): ArchiveCopy {
  const who = shortName(name);
  return {
    title: `Archive ${who}?`,
    description:
      `${who} and everything attached to it (managers, deals, tasks and notes) will become ` +
      'unavailable to everyone, administrators included, until the client is restored. Nothing is ' +
      'deleted. Open tasks are kept and appear again after a restore.',
  };
}

export interface ArchiveNotice {
  /**
   * `archived`: the API said 204. `gone`: 404, there is nothing to archive (it is missing or already
   * archived). `unknown`: network, timeout or 5xx; one read of the client tells what happened.
   * `rejected`: the API said no; it stays in the dialog.
   */
  outcome: 'archived' | 'gone' | 'unknown' | 'rejected';
  tone: 'success' | 'error';
  message: string;
}

export function archiveNotice(outcome: ActionOutcome<unknown>, name: string): ArchiveNotice {
  const who = shortName(name);
  if (outcome.ok) {
    return { outcome: 'archived', tone: 'success', message: `${who} was archived.` };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'error',
      message: `Could not confirm whether ${who} was archived.`,
    };
  }

  switch (error.kind) {
    case 'not_found':
      return {
        outcome: 'gone',
        tone: 'error',
        message: `${who} is no longer available. It does not exist, or it is already archived.`,
      };
    case 'forbidden':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'Only administrators can archive clients.',
      };
    case 'validation':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'The server did not accept this request.',
      };
    default:
      return { outcome: 'rejected', tone: 'error', message: error.message };
  }
}

// What the single read after an unknown outcome found out.
export type ArchiveCheck =
  /** 404: the client is gone from every client route, which is what archiving does. */
  | { kind: 'archived' }
  /** The client is still there: the archive did not happen (yet). */
  | { kind: 'active'; client: Client }
  /** The read failed too (or answered something unexpected): nobody knows. */
  | { kind: 'unverified' };

export function verifyArchive(read: ActionOutcome<Client>): ArchiveCheck {
  if (read.ok) return { kind: 'active', client: read.data };
  if (isApiError(read.error) && read.error.kind === 'not_found') return { kind: 'archived' };
  return { kind: 'unverified' };
}

// The warning that goes with a check that did not end in "archived". Neither is a plain failure.
export function uncertainMessage(check: Exclude<ArchiveCheck, { kind: 'archived' }>, name: string) {
  const who = shortName(name);
  return check.kind === 'active'
    ? `Could not confirm that ${who} was archived. The client is still active; check before trying again.`
    : `Could not confirm whether ${who} was archived. Check the archive before trying again.`;
}

// What the details page shows once the archive request is settled.
export type ArchiveResult =
  | { kind: 'archived' }
  | { kind: 'gone' }
  | { kind: 'active'; client: Client; message: string }
  | { kind: 'unverified'; message: string };
