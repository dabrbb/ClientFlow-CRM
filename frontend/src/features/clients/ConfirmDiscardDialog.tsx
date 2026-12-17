import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

// "Throw away what you typed?" The safe answer is the default (focus starts on it) and also what
// Escape and a click outside mean.
export function ConfirmDiscardDialog({
  open,
  title,
  description,
  keepLabel,
  discardLabel,
  onKeep,
  onDiscard,
}: {
  open: boolean;
  title: string;
  description: string;
  keepLabel: string;
  discardLabel: string;
  onKeep: () => void;
  onDiscard: () => void;
}) {
  const keepRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onKeep()}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          // Radix would focus the first button; the safe one is "keep".
          event.preventDefault();
          keepRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="destructive" onClick={onDiscard}>
            {discardLabel}
          </Button>
          <Button ref={keepRef} onClick={onKeep}>
            {keepLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
