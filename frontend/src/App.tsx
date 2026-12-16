import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { env } from '@/lib/env';

type ApiStatus =
  | { state: 'checking' }
  | { state: 'ok'; name: string; version: string }
  | { state: 'unreachable'; reason: string };

// Placeholder start page for F1: proves the app runs and, because it calls the API from the
// browser, that the backend's CORS_ORIGIN allows this origin. F2 replaces it with the app shell.
export default function App() {
  const [status, setStatus] = useState<ApiStatus>({ state: 'checking' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]);

    fetch(`${env.API_URL}/`, { signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`The API answered HTTP ${response.status}`);
        }
        const body = (await response.json()) as {
          name?: string;
          status?: string;
          version?: string;
        };
        if (body.status !== 'ok') {
          throw new Error('The API reported an unexpected status');
        }
        setStatus({ state: 'ok', name: body.name ?? 'API', version: body.version ?? 'unknown' });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return; // unmounted or restarted: ignore the stale result
        // A network failure and a CORS rejection both surface as a TypeError without details.
        const reason =
          error instanceof TypeError
            ? 'No response. The API is down or does not allow this origin (CORS_ORIGIN).'
            : error instanceof Error
              ? error.message
              : 'Unknown error';
        setStatus({ state: 'unreachable', reason });
      });

    return () => controller.abort();
  }, [attempt]);

  const recheck = () => {
    setStatus({ state: 'checking' });
    setAttempt((value) => value + 1);
  };

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>ClientFlow CRM</CardTitle>
          <CardDescription>The frontend is running.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">API URL: </span>
            <code>{env.API_URL}</code>
          </p>
          <p role="status">
            <span className="text-muted-foreground">API status: </span>
            {status.state === 'checking' && 'checking...'}
            {status.state === 'ok' && (
              <span className="font-medium">
                ok ({status.name} v{status.version})
              </span>
            )}
            {status.state === 'unreachable' && (
              <span className="font-medium text-destructive">unreachable</span>
            )}
          </p>
          {status.state === 'unreachable' && (
            <p className="text-muted-foreground">{status.reason}</p>
          )}
        </CardContent>
        <CardFooter>
          <Button variant="outline" onClick={recheck} disabled={status.state === 'checking'}>
            Check again
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
