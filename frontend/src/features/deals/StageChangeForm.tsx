import type { Ref } from 'react';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { FINAL_STAGE_NOTE, stageChoices, stageCopy } from '@/features/deals/stage-change';
import type { DealStage } from '@/lib/api/endpoints/deals';
import { STAGE_LABELS } from '@/lib/labels';

// The body of the "Change stage" dialog: the stages the deal can move to, the warning for closing
// it, and the two buttons. Stateless and free of requests: the chosen stage, the pending flag and
// every answer come in as props, so each state renders on its own. Moving to an open stage needs
// no second question; only WON and LOST show a warning and a button that says what it does.
export function StageChangeForm({
  current,
  selected,
  pending,
  notice,
  noticeKey,
  cancelRef,
  onSelect,
  onConfirm,
  onCancel,
  onDismissNotice,
}: {
  current: DealStage;
  /** The stage picked in the list, or null before the user picks one. */
  selected: DealStage | null;
  /** The request is running: nothing can be changed, sent again or closed. */
  pending: boolean;
  /** What the API refused, shown as an alert above the buttons. */
  notice: string | null;
  /** A new value remounts the notice, so it is announced and focused again. */
  noticeKey: number;
  /** Cancel is the safe button and takes focus when the dialog opens. */
  cancelRef?: Ref<HTMLButtonElement>;
  onSelect: (stage: DealStage) => void;
  onConfirm: (stage: DealStage) => void;
  onCancel: () => void;
  onDismissNotice: () => void;
}) {
  const choices = stageChoices(current);
  const copy =
    selected !== null && choices.includes(selected) ? stageCopy(current, selected) : null;

  return (
    <form
      noValidate
      aria-busy={pending}
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (copy && selected !== null && !pending) onConfirm(selected);
      }}
    >
      {choices.length === 0 ? (
        <p className="text-sm text-muted-foreground">{FINAL_STAGE_NOTE}</p>
      ) : (
        <fieldset disabled={pending} className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">New stage</legend>
          {choices.map((stage) => (
            <label
              key={stage}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm has-[:checked]:border-ring has-[:checked]:bg-muted has-[:disabled]:cursor-default has-[:disabled]:opacity-60 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
            >
              <input
                type="radio"
                name="stage"
                value={stage}
                checked={selected === stage}
                onChange={() => onSelect(stage)}
                className="size-4 accent-foreground"
              />
              {STAGE_LABELS[stage]}
            </label>
          ))}
        </fieldset>
      )}

      {copy?.warning && (
        <p
          role="note"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {copy.warning}
        </p>
      )}

      {notice && (
        <ActionNotice key={noticeKey} tone="error" message={notice} onDismiss={onDismissNotice} />
      )}

      <DialogFooter>
        {choices.length > 0 && (
          <Button
            type="submit"
            variant={selected === 'LOST' ? 'destructive' : 'default'}
            disabled={pending || copy === null}
            aria-busy={pending}
          >
            {pending ? (copy?.pendingLabel ?? 'Moving…') : (copy?.confirmLabel ?? 'Change stage')}
          </Button>
        )}
        <Button
          ref={cancelRef}
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </DialogFooter>
    </form>
  );
}
