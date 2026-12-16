import { ShieldAlert } from 'lucide-react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

// Shown inside the app layout when a signed-in user opens a section their role may not use. The
// API enforces the rule (403); this only explains it instead of showing an empty error page.
export function AccessDenied() {
  return (
    <Card className="max-w-xl" role="alert">
      <CardHeader>
        <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <ShieldAlert className="size-5" aria-hidden="true" />
        </div>
        <CardTitle>Access denied</CardTitle>
        <CardDescription>
          This section is only available to administrators. Ask an administrator if you need access.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
