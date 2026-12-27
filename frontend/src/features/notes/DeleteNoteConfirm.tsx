import type { Ref } from 'react';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { ActionNotice } from '@/features/clients/ActionNotice';

// The body of the "Delete note" confirmation: the note itself, the refusal (if any) and the two
// buttons. Stateless. "Keep" is the safe answer and gets the focus when the dialog opens.
export function DeleteNoteConfirm({
  content,
  pending,
  notice,
  noticeKey,
  keepRef,
  onKeep,
  onDelete,
  onDismissNotice,
}: {
  content: string;
  pending: boolean;
  notice: string | null;
  noticeKey: number;
  keepRef?: Ref<HTMLButtonElement>;
  onKeep: () => void;
  onDelete: () => void;
  onDismissNotice: () => void;
}) {
  return (
    <div className="grid min-w-0 gap-4" aria-busy={pending}>
      <p className="line-clamp-4 border-l-2 pl-3 text-sm [overflow-wrap:anywhere] whitespace-pre-wrap text-muted-foreground">
        {content}
      </p>
      {notice && (
        <ActionNotice key={noticeKey} tone="error" message={notice} onDismiss={onDismissNotice} />
      )}
      <DialogFooter>
        <Button variant="destructive" disabled={pending} onClick={onDelete}>
          {pending ? 'Deleting…' : 'Delete note'}
        </Button>
        <Button ref={keepRef} variant="outline" disabled={pending} onClick={onKeep}>
          Keep
        </Button>
      </DialogFooter>
    </div>
  );
}
