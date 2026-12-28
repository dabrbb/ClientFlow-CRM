import { useRef, useState } from 'react';
import { Copy, UserPlus } from 'lucide-react';
import { roleValues } from '@/api/schema';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { emailProblem, inviteLink, inviteProblem, opensOnlyHere } from '@/features/users/invite';
import {
  invitationsApi,
  type CreatedInvitation,
  type CreateInvitationBody,
} from '@/lib/api/endpoints/invitations';
import type { User } from '@/lib/api/endpoints/users';
import { formatDate } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/labels';
import { useApiAction } from '@/lib/use-api-action';

// The "Invite" button and its dialog: first the form, then the link. The link is shown only here,
// so while it is on screen a click outside does not close the dialog.
export function InviteDialog({ onChanged }: { onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const invite = useApiAction((body: CreateInvitationBody) => invitationsApi.create(body));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (invite.pending) return;
        if (next) setCreated(null);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus aria-hidden="true" />
          Invite
        </Button>
      </DialogTrigger>
      <DialogContent
        onInteractOutside={(event) => {
          if (invite.pending || created) event.preventDefault();
        }}
      >
        {created ? (
          <InviteLink created={created} onDone={() => setOpen(false)} />
        ) : (
          <InviteForm
            pending={invite.pending}
            onCancel={() => setOpen(false)}
            submit={async (body) => {
              const outcome = await invite.run(body);
              if (outcome === null) return null;
              // Also after a failure: whether there is a new invitation may not be known.
              onChanged();
              if (outcome.ok) {
                setCreated(outcome.data);
                return null;
              }
              return inviteProblem(outcome.error);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function InviteForm({
  pending,
  submit,
  onCancel,
}: {
  pending: boolean;
  submit: (body: CreateInvitationBody) => Promise<ReturnType<typeof inviteProblem> | null>;
  onCancel: () => void;
}) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<User['role']>('MANAGER');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; key: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const refuse = (text: string) => {
    setError(text);
    // The field is disabled while the request runs; wait for the re-enabled one.
    requestAnimationFrame(() => input.current?.focus());
  };

  const onSubmit = async () => {
    if (pending) return;
    const wrong = emailProblem(email);
    if (wrong) return refuse(wrong);

    setError(null);
    const problem = await submit({ email: email.trim(), role });
    if (problem?.email) {
      setNotice(null);
      refuse(problem.email);
    } else if (problem?.message) {
      const text = problem.message;
      setNotice((last) => ({ text, key: (last?.key ?? 0) + 1 }));
    }
  };

  return (
    <form
      noValidate
      aria-busy={pending}
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Invite a person</DialogTitle>
        <DialogDescription>
          You get a link to send them. It works once, for 7 days, and creates an account with this
          email.
        </DialogDescription>
      </DialogHeader>
      {notice && (
        <ActionNotice
          key={notice.key}
          tone="error"
          message={notice.text}
          onDismiss={() => setNotice(null)}
        />
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="invite-email">Email</Label>
        <Input
          ref={input}
          id="invite-email"
          type="email"
          autoComplete="off"
          value={email}
          disabled={pending}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'invite-email-error' : undefined}
          onChange={(event) => {
            setEmail(event.target.value);
            setError(null);
          }}
        />
        {error && (
          <p id="invite-email-error" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="invite-role">Role</Label>
        <Select
          value={role}
          disabled={pending}
          onValueChange={(value) => setRole(value as User['role'])}
        >
          <SelectTrigger id="invite-role" className="w-full" aria-describedby="invite-role-hint">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {roleValues.map((value) => (
              <SelectItem key={value} value={value}>
                {ROLE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p id="invite-role-hint" className="text-xs text-muted-foreground">
          An admin sees every client and manages users.
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? 'Creating…' : 'Create link'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function InviteLink({ created, onDone }: { created: CreatedInvitation; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'copied' | 'by_hand' | null>(null);

  const copy = async () => {
    input.current?.select();
    try {
      // Missing on a plain http address other than localhost: then the text is left selected.
      await navigator.clipboard.writeText(inviteLink(window.location.origin, created.token));
      setState('copied');
    } catch {
      setState('by_hand');
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Send this link</DialogTitle>
        <DialogDescription className="[overflow-wrap:anywhere]">
          It creates the account of {created.email} ({ROLE_LABELS[created.role]}) and works until{' '}
          {formatDate(created.expiresAt)}. Give it only to that person.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="invite-link">Invitation link</Label>
        <div className="flex gap-2">
          <Input
            ref={input}
            id="invite-link"
            readOnly
            autoFocus
            value={inviteLink(window.location.origin, created.token)}
            onFocus={(event) => event.target.select()}
          />
          <Button type="button" onClick={() => void copy()}>
            <Copy aria-hidden="true" />
            Copy
          </Button>
        </div>
        <p role="status" className="text-xs text-muted-foreground">
          {state === 'copied'
            ? 'Copied.'
            : state === 'by_hand'
              ? 'The browser did not allow copying. The link is selected: copy it with the keyboard.'
              : 'It is shown only now. If it is lost, invite the same email again.'}
        </p>
        {opensOnlyHere(window.location.hostname) && (
          <p className="text-xs text-amber-800">
            This address opens only on this computer. To invite from another one, open the CRM by an
            address that works there first.
          </p>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Done
        </Button>
      </DialogFooter>
    </>
  );
}
