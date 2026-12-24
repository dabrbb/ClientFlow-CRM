import { stageChangeNotice } from '@/features/deals/stage-change';
import type { DealNotice } from '@/features/deals/deal-notice';
import { toStageBody } from '@/features/deals/deal-form';
import type { ActionOutcome } from '@/lib/action-runner';
import type { Deal, DealStage, UpdateDealBody } from '@/lib/api/endpoints/deals';

// The whole sequence of one stage change, with no React in it, so "one PATCH, at most one GET,
// never a second PATCH" can be proved by counting calls. The caller passes the two requests in;
// this function only decides what to do with their answers.
//
//   * 200: the PATCH's own answer is the new deal. No GET.
//   * 400, 403 and any other refusal: nothing changed and the user can choose again, so the dialog
//     stays open and shows the text. No GET.
//   * 404: the deal is gone or hidden. The dialog closes, the page says so. No GET.
//   * 409 and an unknown outcome (network, timeout, 5xx): the deal is read once. What the read
//     found decides the message (stageChangeNotice) and, when it succeeded, it is the new deal.
//     If the read fails it is not tried again.
// The PATCH is sent exactly once. Sending it again is the user's decision (a new run).

export interface StageRun {
  /** What the page says. Null while the dialog stays open and shows `dialogMessage` instead. */
  notice: DealNotice | null;
  /** The deal as the API last returned it (the PATCH answer or the one read), if there is one. */
  baseline: Deal | null;
  /** Close the dialog. */
  close: boolean;
  /** What the open dialog shows: only set when `close` is false. */
  dialogMessage: string | null;
}

export async function performStageChange({
  to,
  patch,
  read,
}: {
  to: DealStage;
  /** Sends the PATCH with this body. `null`: another request was running and nothing was sent. */
  patch: (body: UpdateDealBody) => Promise<ActionOutcome<Deal> | null>;
  /** Reads the deal. `null`: it could not be started. */
  read: () => Promise<ActionOutcome<Deal> | null>;
}): Promise<StageRun | null> {
  const outcome = await patch(toStageBody(to));
  if (outcome === null) return null;

  const first = stageChangeNotice(outcome, to, null);

  if (outcome.ok) {
    return { notice: first, baseline: outcome.data, close: true, dialogMessage: null };
  }

  if (first.refresh) {
    // The one read. Whatever it answers (or `null`) is final: it is never repeated.
    const reread = await read();
    const notice =
      reread === null ? { ...first, refresh: false } : stageChangeNotice(outcome, to, reread);
    return {
      notice,
      baseline: reread?.ok ? reread.data : null,
      close: true,
      dialogMessage: null,
    };
  }

  if (first.outcome === 'missing') {
    return { notice: first, baseline: null, close: true, dialogMessage: null };
  }

  return { notice: null, baseline: null, close: false, dialogMessage: first.message };
}
