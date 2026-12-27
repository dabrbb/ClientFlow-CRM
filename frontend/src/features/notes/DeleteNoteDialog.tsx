import { useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DeleteNoteConfirm } from '@/features/notes/DeleteNoteConfirm';
import type { Note } from '@/lib/api/endpoints/notes';

// The confirmation for deleting a note. Controlled: the section owns the request, so the dialog can
// refuse to close while it is in flight (its answer would be lost).
export function DeleteNoteDialog({
  note,
  pending,
  notice,
  noticeKey,
  onKeep,
  onDelete,
  onDismissNotice,
  focusAfterClose,
}: {
  /** The note to delete; null keeps the dialog closed. */
  note: Note | null;
  pending: boolean;
  notice: string | null;
  noticeKey: number;
  onKeep: () => void;
  onDelete: () => void;
  onDismissNotice: () => void;
  focusAfterClose: () => HTMLElement | null;
}) {
  const keepRef = useRef<HTMLButtonElement>(null);
  const guarded = (event: Event) => {
    if (pending) event.preventDefault();
  };

  return (
    <Dialog
      open={note !== null}
      onOpenChange={(next) => {
        if (!next && !pending) onKeep();
      }}
    >
      <DialogContent
        onEscapeKeyDown={guarded}
        onPointerDownOutside={guarded}
        onInteractOutside={guarded}
        onOpenAutoFocus={(event) => {
          // Radix would focus the first button, which is the destructive one.
          event.preventDefault();
          keepRef.current?.focus();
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
          <DialogTitle>Delete this note?</DialogTitle>
          <DialogDescription>
            It will be deleted for everyone who sees this deal. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DeleteNoteConfirm
          content={note?.content ?? ''}
          pending={pending}
          notice={notice}
          noticeKey={noticeKey}
          keepRef={keepRef}
          onKeep={onKeep}
          onDelete={onDelete}
          onDismissNotice={onDismissNotice}
        />
      </DialogContent>
    </Dialog>
  );
}
