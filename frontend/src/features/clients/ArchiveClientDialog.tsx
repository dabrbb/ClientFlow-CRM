import { useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ArchiveClientConfirm } from '@/features/clients/ArchiveClientConfirm';
import type { ArchiveCopy } from '@/features/clients/archive-client';

// The confirmation for archiving a client. Controlled: the action owns the request, so the dialog
// can refuse to close while it is in flight (its answer would be lost). It has no trigger of its
// own, so where focus goes afterwards is decided by `focusAfterClose`.
export function ArchiveClientDialog({
  open,
  copy,
  pending,
  notice,
  noticeKey,
  onKeep,
  onArchive,
  onDismissNotice,
  focusAfterClose,
}: {
  open: boolean;
  copy: ArchiveCopy;
  pending: boolean;
  notice: string | null;
  noticeKey: number;
  onKeep: () => void;
  onArchive: () => void;
  onDismissNotice: () => void;
  focusAfterClose: () => HTMLElement | null;
}) {
  const keepRef = useRef<HTMLButtonElement>(null);
  const guarded = (event: Event) => {
    if (pending) event.preventDefault();
  };

  return (
    <Dialog
      open={open}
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
          <DialogTitle className="break-words">{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <ArchiveClientConfirm
          pending={pending}
          notice={notice}
          noticeKey={noticeKey}
          keepRef={keepRef}
          onKeep={onKeep}
          onArchive={onArchive}
          onDismissNotice={onDismissNotice}
        />
      </DialogContent>
    </Dialog>
  );
}
