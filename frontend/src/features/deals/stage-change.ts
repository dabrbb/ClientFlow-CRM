import {
  DEAL_STAGES,
  canChangeStage,
  isFinalStage,
  isUnknownOutcome,
} from '@/features/deals/deal-form';
import { updateDealNotice, type DealNotice } from '@/features/deals/deal-notice';
import type { ActionOutcome } from '@/lib/action-runner';
import type { Deal, DealStage } from '@/lib/api/endpoints/deals';
import { STAGE_LABELS } from '@/lib/labels';

// The pure rules and texts of moving a deal to another stage. The rule itself (what may move
// where) is deal-form's `canChangeStage`, the same as the API's; this file only decides what to
// offer, what to ask and what to say. Nothing here sends anything.

/** The stages a deal in `current` can be moved to: never the current one, none out of WON or LOST. */
export function stageChoices(current: DealStage): DealStage[] {
  return DEAL_STAGES.filter((stage) => stage !== current && canChangeStage(current, stage));
}

/** Only closing a deal needs an explicit confirmation: it cannot be undone. */
export const needsConfirmation = (to: DealStage): boolean => isFinalStage(to);

export interface StageCopy {
  title: string;
  description: string;
  /** The button that sends the change. */
  confirmLabel: string;
  pendingLabel: string;
  /** Shown only when the move is final, otherwise null. */
  warning: string | null;
  /** The move closes the deal: the button is styled as a destructive one. */
  closes: boolean;
}

export function stageCopy(from: DealStage, to: DealStage): StageCopy {
  if (!stageChoices(from).includes(to)) {
    throw new Error(`A deal in ${from} cannot be moved to ${to}.`);
  }
  const target = STAGE_LABELS[to];
  const closes = needsConfirmation(to);
  return {
    title: closes ? `Mark this deal as ${target.toLowerCase()}?` : 'Change stage',
    description: `Move this deal from ${STAGE_LABELS[from]} to ${target}.`,
    confirmLabel: closes ? `Mark as ${target.toLowerCase()}` : `Move to ${target}`,
    pendingLabel: 'Moving…',
    warning: closes
      ? `A ${target.toLowerCase()} deal is final: its stage cannot be changed again. Its other fields stay editable.`
      : null,
    closes,
  };
}

/** What a deal in a final stage shows instead of the button. */
export const FINAL_STAGE_NOTE = 'This stage is final and can no longer be changed.';

const moved = (to: DealStage): string => `Stage changed to ${STAGE_LABELS[to]}.`;

// The words after a stage change. `outcome` is the PATCH; `reread` is the one GET that follows an
// unknown outcome or a conflict (null when none was made, or not yet). The PATCH is never sent
// again by this code: an unknown outcome that the read does not confirm only warns.
//   * 200: moved.
//   * network, timeout, 5xx: if the read shows the target stage, it did happen (success);
//     another stage means it did not, and the user may choose again; no read, or a failed read:
//     the warning says the outcome is not known.
//   * 409: the API's own text (a final deal cannot move), plus the stage the read found.
//   * 404, 403, 400 and the rest: as for any deal write (`updateDealNotice`).
export function stageChangeNotice(
  outcome: ActionOutcome<Deal>,
  to: DealStage,
  reread: ActionOutcome<Deal> | null,
): DealNotice {
  if (outcome.ok) {
    return { outcome: 'done', tone: 'success', message: moved(to), refresh: false };
  }

  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    const base = 'Could not confirm that the stage was changed.';
    if (reread === null) {
      return { outcome: 'unknown', tone: 'warning', message: base, refresh: true };
    }
    if (reread.ok) {
      if (reread.data.stage === to) {
        return { outcome: 'done', tone: 'success', message: moved(to), refresh: false };
      }
      return {
        outcome: 'unknown',
        tone: 'warning',
        message: `${base} The deal was read again and is still in ${STAGE_LABELS[reread.data.stage]}. Choose the stage again if you still want to change it.`,
        refresh: false,
      };
    }
    if (reread.error.kind === 'not_found') {
      return {
        outcome: 'missing',
        tone: 'error',
        message: 'This deal is no longer available to you.',
        refresh: false,
      };
    }
    return {
      outcome: 'unknown',
      tone: 'warning',
      message: `${base} The deal could not be read again; reload the page to check.`,
      refresh: false,
    };
  }

  if (error.kind === 'conflict') {
    if (reread?.ok) {
      return {
        outcome: 'conflict',
        tone: 'error',
        // The API's text may or may not end with a full stop: never two.
        message: `${error.message.trimEnd().replace(/[.!?]+$/, '')}. The deal is in ${STAGE_LABELS[reread.data.stage]}.`,
        refresh: false,
      };
    }
    return { outcome: 'conflict', tone: 'error', message: error.message, refresh: reread === null };
  }

  return updateDealNotice(outcome);
}
