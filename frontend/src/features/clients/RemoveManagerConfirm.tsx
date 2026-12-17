import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { ActionNotice } from '@/features/clients/ActionNotice';
import type { Ref } from 'react';

// The body of the "Remove manager" confirmation: the refusal (if any) and the two buttons.
// Stateless. "Keep" is the safe answer and gets the focus when the dialog opens.
export function RemoveManagerConfirm({
  pending,
  notice,
  noticeKey,
  keepRef,
  onKeep,
  onRemove,
  onDismissNotice,
}: {
  pending: boolean;
  notice: string | null;
  noticeKey: number;
  keepRef?: Ref<HTMLButtonElement>;
  onKeep: () => void;
  onRemove: () => void;
  onDismissNotice: () => void;
}) {
  return (
    <div className="grid gap-4" aria-busy={pending}>
      {notice && (
        <ActionNotice key={noticeKey} tone="error" message={notice} onDismiss={onDismissNotice} />
      )}
      <DialogFooter>
        <Button variant="destructive" disabled={pending} onClick={onRemove}>
          {pending ? 'Removing…' : 'Remove manager'}
        </Button>
        <Button ref={keepRef} variant="outline" disabled={pending} onClick={onKeep}>
          Keep
        </Button>
      </DialogFooter>
    </div>
  );
}
