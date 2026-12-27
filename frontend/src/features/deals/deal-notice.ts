import type { ActionOutcome } from '@/lib/action-runner';
import { isUnknownOutcome } from '@/features/deals/deal-form';
import { shortName } from '@/features/clients/pool-claim';

// What to tell the user after a deal write. Pure: the screens decide what to do with the result.
// Five outcomes: the write worked; the outcome is unknown (network, timeout, 5xx: it may have
// happened); the target is gone or not visible (404); a business rule said no (409); or the API
// refused the data or the caller (400, 403 and the rest).

export type DealNoticeOutcome = 'done' | 'unknown' | 'missing' | 'conflict' | 'rejected';
type Tone = 'success' | 'warning' | 'error';

export interface DealNotice {
  outcome: DealNoticeOutcome;
  tone: Tone;
  message: string;
  /** The list or the card should be read again: something changed, or may have. */
  refresh: boolean;
}

// After "Create deal". When the outcome is unknown the server's own text is never shown and no retry
// is offered: the deal may exist already, and sending the form again could make a duplicate (the
// API does not check for one).
export function createDealNotice(
  outcome: ActionOutcome<unknown>,
  title: string,
  /** The form has no client chooser, so choosing another one is not an answer. */
  clientFixed = false,
): DealNotice {
  const what = shortName(title);
  if (outcome.ok) {
    return { outcome: 'done', tone: 'success', message: `${what} was created.`, refresh: true };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message: `Could not confirm that ${what} was created. The list was refreshed; check it before sending the form again, because the deal may already exist and a second submit can create a duplicate.`,
      refresh: true,
    };
  }

  switch (error.kind) {
    case 'not_found':
      return {
        outcome: 'missing',
        tone: 'error',
        message: `This client is no longer available to you, so the deal was not created.${clientFixed ? '' : ' Choose another client.'}`,
        refresh: false,
      };
    case 'forbidden':
      return {
        outcome: 'rejected',
        tone: 'error',
        message: 'You are not allowed to create deals.',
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

// After "Save" (fields) or a stage change. Both are a PATCH, so trying again after an unknown
// outcome is safe: the text says so and the screen keeps the input. A 409 is the stage rule: its
// text from the API says which move was refused.
export function updateDealNotice(outcome: ActionOutcome<unknown>): DealNotice {
  if (outcome.ok) {
    return { outcome: 'done', tone: 'success', message: 'Changes saved.', refresh: false };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      outcome: 'unknown',
      tone: 'warning',
      message:
        'Could not confirm that the changes were saved. Your input is kept: check the connection and try again. Saving the same values twice is safe.',
      refresh: true,
    };
  }

  switch (error.kind) {
    case 'not_found':
      return {
        outcome: 'missing',
        tone: 'error',
        message: 'This deal is no longer available to you, so the changes were not saved.',
        refresh: false,
      };
    case 'conflict':
      return {
        outcome: 'conflict',
        tone: 'error',
        message: error.message,
        refresh: true,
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
