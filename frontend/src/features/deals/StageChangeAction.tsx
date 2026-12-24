import { useRef, useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DealNotice } from '@/features/deals/deal-notice';
import { StageChangeDialog } from '@/features/deals/StageChangeDialog';
import { FINAL_STAGE_NOTE, stageChoices } from '@/features/deals/stage-change';
import { performStageChange } from '@/features/deals/stage-change-run';
import { dealsApi, type Deal, type UpdateDealBody } from '@/lib/api/endpoints/deals';
import { useApiAction } from '@/lib/use-api-action';

/** The element that takes focus when a stage change ends and the button is gone (a closed deal). */
export const DEAL_NOTICE_ID = 'deal-notice';

// "Change stage" on a deal's card: the button, the dialog and the requests behind it. What happened
// goes up through `onResult` (a page notice and, when the API returned the deal, the deal itself);
// this component shows nothing on the page. The sequence (one PATCH, at most one read, no retries)
// is `performStageChange`; this only wires it to the requests, the dialog and focus.
//
// The dialog stays open and locked for the whole sequence, the PATCH and the read that may follow
// it, so the answer cannot be lost and nothing can be sent twice.
export function StageChangeAction({
  deal,
  onResult,
}: {
  deal: Deal;
  onResult: (result: { notice: DealNotice; baseline: Deal | null }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageKey, setMessageKey] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  // A ref, not the state: a second click can arrive before React has re-rendered with `busy`, and
  // its "nothing was sent" must not unlock the dialog while the first request is still running.
  const running = useRef(false);
  const update = useApiAction((body: UpdateDealBody) => dealsApi.update(deal.id, body));
  const reread = useApiAction<void, Awaited<ReturnType<typeof dealsApi.get>>>(() =>
    dealsApi.get(deal.id),
  );

  const onConfirm = async (to: Parameters<typeof performStageChange>[0]['to']) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage(null);
    let run;
    try {
      run = await performStageChange({
        to,
        patch: (body) => update.run(body),
        read: () => reread.run(),
      });
    } finally {
      running.current = false;
      setBusy(false);
    }
    if (run === null) return;
    if (run.close && run.notice) {
      setOpen(false);
      onResult({ notice: run.notice, baseline: run.baseline });
      return;
    }
    // A refusal that leaves the choice open: the text goes inside the dialog.
    setMessage(run.dialogMessage);
    setMessageKey((key) => key + 1);
  };

  const final = stageChoices(deal.stage).length === 0;

  return (
    <>
      {final ? (
        <p className="max-w-xs text-xs text-muted-foreground">{FINAL_STAGE_NOTE}</p>
      ) : (
        <Button
          ref={button}
          variant="outline"
          size="sm"
          onClick={() => {
            setMessage(null);
            setOpen(true);
          }}
        >
          <ArrowRightLeft aria-hidden="true" />
          Change stage
        </Button>
      )}
      {/* Rendered for a closed deal too, so a dialog that is closing is never cut off mid-way. */}
      <StageChangeDialog
        open={open}
        current={deal.stage}
        pending={busy}
        notice={message}
        noticeKey={messageKey}
        onConfirm={(stage) => void onConfirm(stage)}
        onClose={() => setOpen(false)}
        onDismissNotice={() => setMessage(null)}
        // The button is gone after a move to WON or LOST: the notice is where focus belongs then.
        focusAfterClose={() => button.current ?? document.getElementById(DEAL_NOTICE_ID)}
      />
    </>
  );
}
