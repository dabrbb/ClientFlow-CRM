import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { TitleLinkRenderer } from '@/features/deals/DealsTable';
import { StageBadge } from '@/features/deals/StageBadge';
import type { Deal } from '@/lib/api/endpoints/deals';
import { getErrorMessage } from '@/lib/api/errors';
import { formatAmount, formatDueDate } from '@/lib/format';
import type { ApiResource } from '@/lib/use-api-resource';

// More than this and the rest is one click away, on the Deals page.
export const CLIENT_DEALS_SHOWN = 10;

function DealItem({ deal, titleLink }: { deal: Deal; titleLink: TitleLinkRenderer }) {
  const details = [
    deal.value !== null && formatAmount(deal.value),
    deal.expectedCloseDate !== null && `Close date ${formatDueDate(deal.expectedCloseDate)}`,
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
      <div className="grid min-w-0 gap-1">
        <span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
          {titleLink(deal, deal.title)}
        </span>
        {details.length > 0 && (
          <span className="text-xs text-muted-foreground tabular-nums">{details.join(' · ')}</span>
        )}
      </div>
      <StageBadge stage={deal.stage} />
    </li>
  );
}

// The "Deals" section of a client for one load. Its own request, its own states: a failure here
// never touches the client card above it. It holds no hooks and no router.
export function ClientDealsCard({
  resource,
  action,
  notice,
  titleLink,
  allLink,
}: {
  /** `data`: the deals of this client only, in the order to show. */
  resource: Pick<ApiResource<Deal[]>, 'status' | 'data' | 'error' | 'reload'>;
  /** Next to the heading (the New deal button). */
  action: ReactNode;
  /** The answer to the last action. */
  notice?: ReactNode;
  titleLink: TitleLinkRenderer;
  /** Wraps the text of the link to the full list. */
  allLink: (children: ReactNode) => ReactNode;
}) {
  const { status, data, error, reload } = resource;

  let body;
  if (data !== null) {
    body =
      data.length > 0 ? (
        <>
          <ul className="divide-y" aria-label="Deals">
            {data.slice(0, CLIENT_DEALS_SHOWN).map((deal) => (
              <DealItem key={deal.id} deal={deal} titleLink={titleLink} />
            ))}
          </ul>
          {data.length > CLIENT_DEALS_SHOWN && (
            <p className="text-sm">{allLink(`View all ${data.length} deals`)}</p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No deals yet.</p>
      );
  } else if (status === 'error') {
    body = (
      <div className="grid gap-3" role="alert">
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
      <div role="status" aria-label="Loading deals" className="grid gap-3">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/5" />
      </div>
    );
  }

  return (
    <Card aria-busy={status === 'loading'}>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 className="text-base font-medium">Deals</h3>
          {action}
        </div>
        {notice}
        {body}
      </CardContent>
    </Card>
  );
}
