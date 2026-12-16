import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getErrorMessage } from '@/lib/api/errors';
import type { ApiResource } from '@/lib/use-api-resource';

// The frame every list page shares. It decides only between three things: there is data (the
// caller draws it, including its own empty and out-of-range cases), the load failed (message and
// Try again), or nothing has arrived yet (the skeleton). It holds no hooks, so each state can be
// rendered alone. Old data wins over the skeleton while a reload is in flight.
export function ListCard<T>({
  resource,
  loadingLabel,
  skeleton,
  children,
}: {
  resource: Pick<ApiResource<T>, 'status' | 'data' | 'error' | 'reload'>;
  loadingLabel: string;
  skeleton: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { status, data, error, reload } = resource;

  let body: ReactNode;
  if (data !== null) {
    body = children(data);
  } else if (status === 'error') {
    body = (
      <div className="grid gap-3 p-6" role="alert">
        <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
        <div>
          <Button variant="outline" size="sm" onClick={reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div role="status" aria-label={loadingLabel}>
        {skeleton}
      </div>
    );
  }

  return (
    <Card className="min-w-0 gap-0 py-0" aria-busy={status === 'loading'}>
      {body}
    </Card>
  );
}
