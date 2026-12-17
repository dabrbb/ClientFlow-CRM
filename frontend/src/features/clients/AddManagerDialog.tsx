import { useRef, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { AddManagerForm } from '@/features/clients/AddManagerForm';
import {
  addManagerNotice,
  candidates,
  validSelection,
  type AddManagerNotice,
} from '@/features/clients/add-manager';
import type { ActionOutcome } from '@/lib/action-runner';
import type { ClientManager } from '@/lib/api/endpoints/clients';
import { usersApi } from '@/lib/api/endpoints/users';
import { useApiResource } from '@/lib/use-api-resource';

// The "Add manager" button and its dialog. The request lives outside (in the section), so the
// dialog can refuse to close while it is in flight; the panel inside is mounted only while the
// dialog is open, so opening it always loads the users again and closing it clears everything.
//
// A refused request (409, 404, 400, ...) is shown in the dialog. An added manager, and an answer
// that does not say whether the user was added (network, timeout, 5xx), end the dialog and go to
// `onResult`: the section shows the message and loads the managers again.
export function AddManagerDialog({
  assigned,
  pending,
  submit,
  onResult,
  focusAfterSettled,
}: {
  assigned: readonly ClientManager[];
  pending: boolean;
  submit: (userId: number) => Promise<ActionOutcome<ClientManager> | null>;
  onResult: (notice: AddManagerNotice) => void;
  /** Where focus goes when the dialog has closed after a result (default: back to the button). */
  focusAfterSettled?: () => HTMLElement | null;
}) {
  const [open, setOpen] = useState(false);
  const settled = useRef(false);

  const guarded = (event: Event) => {
    if (pending) event.preventDefault();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // No way out while the request is in flight: its answer would be lost.
        if (!next && pending) return;
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <UserPlus aria-hidden="true" />
          Add manager
        </Button>
      </DialogTrigger>
      <DialogContent
        onEscapeKeyDown={guarded}
        onPointerDownOutside={guarded}
        onInteractOutside={guarded}
        onCloseAutoFocus={(event) => {
          // Radix would put focus back on the button; after a result the section's message needs it.
          const target = settled.current ? focusAfterSettled?.() : null;
          settled.current = false;
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Add manager</DialogTitle>
          <DialogDescription>
            Choose someone to work on this client. They see it at once; there is no confirmation
            step on their side.
          </DialogDescription>
        </DialogHeader>
        <AddManagerPanel
          assigned={assigned}
          pending={pending}
          submit={submit}
          onClose={() => setOpen(false)}
          onResult={(notice) => {
            if (notice.outcome !== 'rejected') settled.current = true;
            onResult(notice);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function AddManagerPanel({
  assigned,
  pending,
  submit,
  onClose,
  onResult,
}: {
  assigned: readonly ClientManager[];
  pending: boolean;
  submit: (userId: number) => Promise<ActionOutcome<ClientManager> | null>;
  onClose: () => void;
  onResult: (notice: AddManagerNotice) => void;
}) {
  const users = useApiResource((signal) => usersApi.colleagues(signal));
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeKey, setNoticeKey] = useState(0);

  const onSubmit = async () => {
    if (pending || users.data === null) return;
    const pickable = candidates(users.data, assigned);
    const id = validSelection(selected, pickable);
    const person = pickable.find((user) => user.id === id);
    if (id === null || !person) return;

    // `null`: another request is already running (a double click or a double Enter).
    const outcome = await submit(id);
    if (outcome === null) return;

    const result = addManagerNotice(outcome, person.name);
    if (result.outcome === 'rejected') {
      setNotice(result.message);
      setNoticeKey((key) => key + 1);
    } else {
      onClose();
    }
    onResult(result);
  };

  return (
    <AddManagerForm
      users={users}
      assigned={assigned}
      query={query}
      selected={selected}
      pending={pending}
      notice={notice}
      noticeKey={noticeKey}
      onQuery={setQuery}
      onSelect={(id) => {
        setSelected(id);
        setNotice(null);
      }}
      onSubmit={() => void onSubmit()}
      onCancel={() => {
        if (!pending) onClose();
      }}
      onDismissNotice={() => setNotice(null)}
    />
  );
}
