import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearch } from '@tanstack/react-router';
import { Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isApiError } from '@/lib/api/errors';
import { authStore } from '@/lib/auth/auth';
import { sanitizeRedirect } from '@/lib/auth/safe-redirect';
import { useAuth } from '@/lib/auth/use-auth';

function describeError(error: unknown): string {
  if (!isApiError(error)) return 'Something went wrong. Try again.';
  // A wrong password is a 401 here (not an expired session), and the backend text is the same for
  // an unknown email, so it is safe to show as is.
  if (error.kind === 'validation') return error.messages[0] ?? error.message;
  return error.message;
}

export function LoginPage() {
  const router = useRouter();
  const { redirect } = useSearch({ from: '/login' });
  const { status, notice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Sign in · ClientFlow CRM';
  }, []);

  // After the form, and also when another tab signs in. The target is checked again here: this is the
  // line that navigates, so it must not trust its input.
  useEffect(() => {
    if (status === 'authenticated') {
      router.history.replace(sanitizeRedirect(redirect) ?? '/dashboard');
    }
  }, [status, redirect, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await authStore.signIn(email.trim(), password);
    } catch (caught) {
      setError(describeError(caught));
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <form onSubmit={(event) => void handleSubmit(event)} noValidate>
          <CardHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Workflow className="size-5" aria-hidden="true" />
            </div>
            <CardTitle>Sign in to ClientFlow CRM</CardTitle>
            <CardDescription>Use the email and password of your account.</CardDescription>
          </CardHeader>
          <CardContent className="mt-4 grid gap-4">
            {notice && !error && (
              <p role="status" className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                {notice}
              </p>
            )}
            {error && (
              <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
          </CardContent>
          <CardFooter className="mt-4">
            <Button type="submit" className="w-full" disabled={submitting || !email || !password}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}
