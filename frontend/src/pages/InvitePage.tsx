import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  acceptProblem,
  validateAccept,
  type AcceptErrors,
  type AcceptField,
} from '@/features/invite/accept-form';
import { toApiError } from '@/lib/api/errors';
import { authApi, authStore } from '@/lib/auth/auth';
import type { InvitationInfo } from '@/lib/auth/auth-api';
import { useAuth } from '@/lib/auth/use-auth';
import { formatDate } from '@/lib/format';
import { useApiResource } from '@/lib/use-api-resource';

const LINK = 'font-medium underline underline-offset-2';

function Shell({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Workflow className="size-5" aria-hidden="true" />
          </div>
          <CardTitle>{title}</CardTitle>
          {description && (
            <CardDescription className="[overflow-wrap:anywhere]">{description}</CardDescription>
          )}
        </CardHeader>
        {children && <CardContent className="grid gap-4">{children}</CardContent>}
      </Card>
    </main>
  );
}

const toSignIn = (
  <Link to="/login" search={{ redirect: undefined }} className={LINK}>
    Go to sign-in
  </Link>
);

function Gone({ message }: { message: string }) {
  return (
    <Shell title="This invitation does not work" description={message}>
      <p className="text-sm">{toSignIn}</p>
    </Shell>
  );
}

// The page of an invitation link: /invite#<secret>. The secret stands after the "#", which browsers
// do not send to a server, and goes to the API in the body of a request.
export function InvitePage() {
  const token = useLocation({ select: (location) => location.hash });
  const { status, user } = useAuth();
  // Once the form is sent, a session is what it is waiting for, not somebody else's.
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    document.title = 'Invitation · ClientFlow CRM';
  }, []);

  if (token === '') {
    return (
      <Gone message="The link is not complete. Copy it again, with everything after the # sign." />
    );
  }
  if (status === 'authenticated' && !joining) {
    return (
      <Shell
        title="You are signed in"
        description={`This link creates an account for a new person, but this browser is signed in as ${user?.name}.`}
      >
        <Button variant="outline" onClick={() => void authStore.signOut()}>
          Sign out and use the link
        </Button>
        <p className="text-sm">
          <Link to="/dashboard" className={LINK}>
            Back to the CRM
          </Link>
        </p>
      </Shell>
    );
  }
  // The key: another link opened in the same tab changes only the hash and must start over.
  return <Invitation key={token} token={token} onSend={() => setJoining(true)} />;
}

function Invitation({ token, onSend }: { token: string; onSend: () => void }) {
  const { data, error, reload } = useApiResource((signal) =>
    authApi.checkInvitation(token, signal),
  );
  const [gone, setGone] = useState<string | null>(null);

  if (gone !== null) return <Gone message={gone} />;
  if (error?.kind === 'not_found') return <Gone message={error.message} />;
  if (error) {
    return (
      <Shell title="The invitation could not be checked" description={error.message}>
        <Button variant="outline" onClick={reload}>
          Try again
        </Button>
      </Shell>
    );
  }
  if (!data) {
    return (
      <Shell title="Checking the invitation…">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </Shell>
    );
  }
  return <AcceptForm token={token} info={data} onSend={onSend} onGone={setGone} />;
}

function AcceptForm({
  token,
  info,
  onSend,
  onGone,
}: {
  token: string;
  info: InvitationInfo;
  onSend: () => void;
  onGone: (message: string) => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState({ name: '', password: '' });
  const [errors, setErrors] = useState<AcceptErrors>({});
  const [notice, setNotice] = useState<{ message: string; signIn: boolean } | null>(null);
  const [visible, setVisible] = useState(false);
  const [sending, setSending] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const refuse = (next: AcceptErrors) => {
    setErrors(next);
    const first = next.name ? 'name' : 'password';
    // The fields are disabled while the request runs; wait for the re-enabled ones.
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`#${first}`)?.focus());
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const wrong = validateAccept(values);
    if (Object.keys(wrong).length > 0) return refuse(wrong);

    setSending(true);
    setNotice(null);
    onSend();
    try {
      await authStore.acceptInvitation({ token, ...values, name: values.name.trim() });
      // The secret goes out of the address; if the session did not start, the guard shows sign-in.
      router.history.replace('/dashboard');
    } catch (caught) {
      setSending(false);
      const problem = acceptProblem(toApiError(caught));
      if (problem.kind === 'gone') onGone(problem.message);
      else if (problem.kind === 'fields') refuse(problem.errors);
      else setNotice(problem);
    }
  }

  const field = (name: AcceptField) => ({
    id: name,
    value: values[name],
    disabled: sending,
    'aria-required': true,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
    onChange: (event: { target: { value: string } }) => {
      setValues((current) => ({ ...current, [name]: event.target.value }));
      setErrors((current) => ({ ...current, [name]: undefined }));
    },
  });
  const problem = (name: AcceptField) =>
    errors[name] && (
      <p id={`${name}-error`} className="text-sm text-destructive">
        {errors[name]}
      </p>
    );

  return (
    <Shell
      title="Create your account"
      description={`You were invited to ClientFlow CRM. The link works until ${formatDate(info.expiresAt)}.`}
    >
      <form
        ref={form}
        noValidate
        className="grid gap-4"
        aria-busy={sending}
        onSubmit={(event) => void handleSubmit(event)}
      >
        {notice && (
          <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {notice.message} {notice.signIn && toSignIn}
          </p>
        )}
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          {/* Read-only, not plain text: a password manager saves it together with the password. */}
          <Input id="email" type="email" autoComplete="username" readOnly value={info.email} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="name">Your name</Label>
          <Input type="text" autoComplete="name" autoFocus {...field('name')} />
          {problem('name')}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">Password</Label>
          <Input
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            {...field('password')}
          />
          {problem('password')}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={visible}
              onChange={(event) => setVisible(event.target.checked)}
            />
            Show password
          </label>
        </div>
        <Button type="submit" disabled={sending}>
          {sending ? 'Creating…' : 'Create account'}
        </Button>
      </form>
    </Shell>
  );
}
