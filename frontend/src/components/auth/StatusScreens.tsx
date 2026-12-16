import { Loader2, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { authStore } from '@/lib/auth/auth';

export function LoadingScreen() {
  return (
    <main
      className="flex min-h-svh items-center justify-center p-6 text-muted-foreground"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
      <span className="text-sm">Loading…</span>
    </main>
  );
}

// The session is kept; only the server could not be reached while restoring it.
export function UnavailableScreen() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <WifiOff className="size-5" aria-hidden="true" />
          </div>
          <CardTitle>Cannot reach the server</CardTitle>
          <CardDescription>
            You are still signed in. Check your connection and that the API is running, then try
            again.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-center gap-2">
          <Button onClick={() => void authStore.bootstrap()}>Try again</Button>
          <Button variant="outline" onClick={() => void authStore.signOut()}>
            Sign out
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
