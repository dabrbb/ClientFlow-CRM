import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/features/clients/StatusBadge';
import type { Client } from '@/lib/api/endpoints/clients';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { formatDateTime } from '@/lib/format';
import type { ApiResource } from '@/lib/use-api-resource';

// A missing value is a dash, never the word "null"; a visually hidden text says what it means.
function Value({ value }: { value: string | null }) {
  return value ? (
    <span className="break-words">{value}</span>
  ) : (
    <>
      <span aria-hidden className="text-muted-foreground">
        —
      </span>
      <span className="sr-only">Not provided</span>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

// What the user sees for a client that does not exist, is archived, or is not theirs: the API
// answers all three with the same 404, and so does this screen. An id that could not be a client
// id at all ("abc") ends here too, without a request.
export function ClientNotFound({ back }: { back: ReactNode }) {
  return (
    <Card>
      <CardContent className="grid gap-3" role="status">
        <h2 className="text-base font-medium">Client not found</h2>
        <p className="text-sm text-muted-foreground">
          This client does not exist, was archived, or is not assigned to you.
        </p>
        <div>{back}</div>
      </CardContent>
    </Card>
  );
}

export function ClientDetailsSkeleton() {
  return (
    <Card>
      <CardContent className="grid gap-6">
        <div className="grid gap-2">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="grid gap-1">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function ClientCard({ client, action }: { client: Client; action?: ReactNode }) {
  return (
    <Card>
      <CardContent className="grid gap-6">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="grid min-w-0 gap-2">
            <h2 className="text-lg font-semibold break-words">{client.name}</h2>
            <div>
              <StatusBadge status={client.status} />
            </div>
          </div>
          {action}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Email">
            <Value value={client.email} />
          </Field>
          <Field label="Phone">
            <Value value={client.phone} />
          </Field>
          <Field label="Created">{formatDateTime(client.createdAt)}</Field>
          <Field label="Last updated">{formatDateTime(client.updatedAt)}</Field>
        </dl>
      </CardContent>
    </Card>
  );
}

// The body of the details page for one load: skeleton, "not found", an error with a retry, or the
// card. It takes the resource as a prop and holds no hooks, so each state renders alone. Old data
// wins over the skeleton while a reload is in flight, like in the lists.
export function ClientDetailsContent({
  resource,
  back,
  renderCard = (client) => <ClientCard client={client} />,
}: {
  resource: Pick<ApiResource<Client>, 'status' | 'data' | 'error' | 'reload'>;
  /** The "Back to clients" link, passed in so this component needs no router. */
  back: ReactNode;
  /** How a loaded client is drawn (the page adds the Edit button); a plain card by default. */
  renderCard?: (client: Client) => ReactNode;
}) {
  const { status, data, error, reload } = resource;

  if (data !== null) {
    return <div aria-busy={status === 'loading'}>{renderCard(data)}</div>;
  }
  if (status === 'error') {
    if (isApiError(error) && error.kind === 'not_found') return <ClientNotFound back={back} />;
    return (
      <Card>
        <CardContent className="grid gap-3" role="alert">
          <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
          <div>
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  return (
    <div role="status" aria-label="Loading client" aria-busy="true">
      <ClientDetailsSkeleton />
    </div>
  );
}
