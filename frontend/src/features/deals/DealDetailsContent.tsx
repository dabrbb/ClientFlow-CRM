import type { ReactNode } from 'react';
import { EmptyValue } from '@/components/table-parts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/features/clients/StatusBadge';
import { StageBadge } from '@/features/deals/StageBadge';
import type { Deal } from '@/lib/api/endpoints/deals';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { formatAmount, formatDateTime, formatDueDate } from '@/lib/format';
import type { ApiResource } from '@/lib/use-api-resource';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

// What the user sees for a deal that does not exist, whose client is archived, or that is not on
// their clients: the API answers all of these with the same 404, and so does this screen. An id that
// could not be a deal id at all ("abc", a number beyond the database's range) ends here too, without
// a request.
export function DealNotFound({ back }: { back: ReactNode }) {
  return (
    <Card>
      <CardContent className="grid gap-3" role="status">
        <h2 className="text-base font-medium">Deal not found</h2>
        <p className="text-sm text-muted-foreground">
          This deal does not exist, its client was archived, or it is not on one of your clients.
        </p>
        <div>{back}</div>
      </CardContent>
    </Card>
  );
}

export function DealDetailsSkeleton() {
  return (
    <Card>
      <CardContent className="grid gap-6">
        <div className="grid gap-2">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 5 }, (_, index) => (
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

// `clientLink` wraps the client's name in a link; it is passed in because only the page knows the
// router. Without it the name is plain text, so the card renders on its own. The client's e-mail
// and phone are in the response but are not repeated here: they belong to the client's page.
export function DealCard({
  deal,
  clientLink,
  action,
}: {
  deal: Deal;
  /** Shown beside the title (the Edit button), top right. */
  action?: ReactNode;
  clientLink?: (client: Deal['client'], children: ReactNode) => ReactNode;
}) {
  const name = <span className="break-words">{deal.client.name}</span>;
  return (
    <Card>
      <CardContent className="grid gap-6">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="grid min-w-0 gap-2">
            <h2 className="text-lg font-semibold break-words">{deal.title}</h2>
            <div>
              <StageBadge stage={deal.stage} />
            </div>
          </div>
          {action}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Client">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {clientLink ? clientLink(deal.client, name) : name}
              <StatusBadge status={deal.client.status} />
            </span>
          </Field>
          <Field label="Value">
            {deal.value === null ? (
              <EmptyValue />
            ) : (
              <span className="tabular-nums">{formatAmount(deal.value)}</span>
            )}
          </Field>
          <Field label="Expected close date">
            {deal.expectedCloseDate === null ? (
              <EmptyValue />
            ) : (
              formatDueDate(deal.expectedCloseDate)
            )}
          </Field>
          <Field label="Created">{formatDateTime(deal.createdAt)}</Field>
          <Field label="Last updated">{formatDateTime(deal.updatedAt)}</Field>
        </dl>
      </CardContent>
    </Card>
  );
}

// The body of the deal page for one load: skeleton, "not found", an error with a retry, or the
// card. It takes the resource as a prop and holds no hooks, so each state renders alone. Old data
// wins over the skeleton while a reload is in flight, like in the lists.
export function DealDetailsContent({
  resource,
  back,
  clientLink,
  renderCard = (deal) => <DealCard deal={deal} clientLink={clientLink} />,
}: {
  resource: Pick<ApiResource<Deal>, 'status' | 'data' | 'error' | 'reload'>;
  /** The "Back to deals" link, passed in so this component needs no router. */
  back: ReactNode;
  clientLink?: (client: Deal['client'], children: ReactNode) => ReactNode;
  /** Draws the card; the page uses it to add the Edit button. Default: the plain card. */
  renderCard?: (deal: Deal) => ReactNode;
}) {
  const { status, data, error, reload } = resource;

  if (data !== null) {
    return <div aria-busy={status === 'loading'}>{renderCard(data)}</div>;
  }
  if (status === 'error') {
    if (isApiError(error) && error.kind === 'not_found') return <DealNotFound back={back} />;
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
    <div role="status" aria-label="Loading deal" aria-busy="true">
      <DealDetailsSkeleton />
    </div>
  );
}
