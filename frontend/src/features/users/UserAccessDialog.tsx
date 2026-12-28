import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { accessCopy } from '@/features/users/user-access';
import type { User } from '@/lib/api/endpoints/users';

// Asks before a user is disabled or enabled. The page owns the request; the dialog stays open and
// locked while it runs, because its answer would be lost otherwise.
export function UserAccessDialog({
  user,
  pending,
  onCancel,
  onConfirm,
  focusAfterClose,
}: {
  /** Whom it is about; null when closed. */
  user: User | null;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  focusAfterClose: () => HTMLElement | null;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const guarded = (event: Event) => {
    if (pending) event.preventDefault();
  };
  // The last person stays on screen while the closing dialog fades out.
  const [shown, setShown] = useState(user);
  if (user && user !== shown) setShown(user);
  const copy = shown && accessCopy(shown);

  return (
    <Dialog
      open={user !== null}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <DialogContent
        onEscapeKeyDown={guarded}
        onPointerDownOutside={guarded}
        onInteractOutside={guarded}
        onOpenAutoFocus={(event) => {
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
          <DialogTitle className="[overflow-wrap:anywhere]">{copy?.title}</DialogTitle>
          <DialogDescription>{copy?.description}</DialogDescription>
        </DialogHeader>
        <DialogFooter aria-busy={pending}>
          <Button
            variant={shown?.disabledAt ? 'default' : 'destructive'}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? copy?.pending : copy?.confirm}
          </Button>
          <Button ref={cancelRef} variant="outline" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
