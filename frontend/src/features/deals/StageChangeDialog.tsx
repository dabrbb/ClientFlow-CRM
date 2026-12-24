import { useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { StageChangeForm } from '@/features/deals/StageChangeForm';
import type { DealStage } from '@/lib/api/endpoints/deals';
import { STAGE_LABELS } from '@/lib/labels';

// The dialog for moving a deal to another stage. Controlled: whoever owns the request decides
// `open` and `pending`, so the dialog can refuse to close while the answer is still on its way (it
// would be lost). It has no trigger of its own: where focus goes after it closes is decided by
// `focusAfterClose`. The panel inside is mounted only while the dialog is open, so every opening
// starts with no stage chosen.
export function StageChangeDialog({
  open,
  current,
  pending,
  notice,
  noticeKey,
  onConfirm,
  onClose,
  onDismissNotice,
  focusAfterClose,
}: {
  open: boolean;
  /** The stage the deal is in now. */
  current: DealStage;
  pending: boolean;
  notice: string | null;
  noticeKey: number;
  /** The user confirmed moving to this stage; the owner sends the request. */
  onConfirm: (stage: DealStage) => void;
  onClose: () => void;
  onDismissNotice: () => void;
  /** The element that opened the dialog (the button), or null to leave it to the browser. */
  focusAfterClose: () => HTMLElement | null;
}) {
  const guarded = (event: Event) => {
    if (pending) event.preventDefault();
  };
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent
        onEscapeKeyDown={guarded}
        onPointerDownOutside={guarded}
        onInteractOutside={guarded}
        onOpenAutoFocus={(event) => {
          // Radix would focus the first control; the safe one is Cancel.
          event.preventDefault();
          cancelRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          const target = focusAfterClose();
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Change stage</DialogTitle>
          <DialogDescription>
            The deal is in {STAGE_LABELS[current]} now. Choose the stage to move it to.
          </DialogDescription>
        </DialogHeader>
        <Panel
          current={current}
          pending={pending}
          notice={notice}
          noticeKey={noticeKey}
          cancelRef={cancelRef}
          onConfirm={onConfirm}
          onClose={onClose}
          onDismissNotice={onDismissNotice}
        />
      </DialogContent>
    </Dialog>
  );
}

// The chosen stage lives here, not in the dialog: Radix unmounts the content when it closes, so
// opening again starts clean.
function Panel({
  current,
  pending,
  notice,
  noticeKey,
  cancelRef,
  onConfirm,
  onClose,
  onDismissNotice,
}: {
  current: DealStage;
  pending: boolean;
  notice: string | null;
  noticeKey: number;
  cancelRef: React.RefObject<HTMLButtonElement | null>;
  onConfirm: (stage: DealStage) => void;
  onClose: () => void;
  onDismissNotice: () => void;
}) {
  const [selected, setSelected] = useState<DealStage | null>(null);
  return (
    <StageChangeForm
      current={current}
      selected={selected}
      pending={pending}
      notice={notice}
      noticeKey={noticeKey}
      cancelRef={cancelRef}
      onSelect={setSelected}
      onConfirm={onConfirm}
      onCancel={() => {
        if (!pending) onClose();
      }}
      onDismissNotice={onDismissNotice}
    />
  );
}
