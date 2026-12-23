import { ArrowLeft } from 'lucide-react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { parseDealId } from '@/features/deals/deal-id';
import { DealDetailsContent, DealNotFound } from '@/features/deals/DealDetailsContent';
import type { DealsPageParams } from '@/features/deals/deals-query';
import { dealsApi } from '@/lib/api/endpoints/deals';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/deals/$dealId');

// Goes back to the list exactly as it was left: the link opening this page carries the list's
// search, filters, sort and page in its own search string, and they are handed back here.
function BackLink({ list }: { list: DealsPageParams }) {
  return (
    <Link
      to="/deals"
      search={list}
      className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Back to deals
    </Link>
  );
}

function DealDetailsLoader({ id, list }: { id: number; list: DealsPageParams }) {
  const resource = useApiResource((signal) => dealsApi.get(id, signal), id);
  return (
    <DealDetailsContent
      resource={resource}
      back={<BackLink list={list} />}
      clientLink={(client, children) => (
        <Link
          to="/clients/$clientId"
          params={{ clientId: String(client.id) }}
          className="rounded-sm font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {children}
        </Link>
      )}
    />
  );
}

export function DealDetailsPage() {
  const { dealId } = route.useParams();
  const list = route.useSearch();
  const id = parseDealId(dealId);

  return (
    <div className="grid gap-4">
      <BackLink list={list} />
      {id === null ? (
        // Not a possible deal id: no request is made.
        <DealNotFound back={<BackLink list={list} />} />
      ) : (
        // Keyed by id: moving from one deal to another starts clean instead of showing the old card.
        <DealDetailsLoader key={id} id={id} list={list} />
      )}
    </div>
  );
}
