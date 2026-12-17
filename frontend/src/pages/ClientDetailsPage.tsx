import { ArrowLeft } from 'lucide-react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ClientDetailsContent, ClientNotFound } from '@/features/clients/ClientDetailsContent';
import { parseClientId } from '@/features/clients/client-id';
import type { ClientsPageParams } from '@/features/clients/clients-query';
import { clientsApi } from '@/lib/api/endpoints/clients';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/clients/$clientId');

// Goes back to the list exactly as it was left: the link opening this page carries the list's
// search, filters, sort and page in its own search string, and they are handed back here.
function BackLink({ list }: { list: ClientsPageParams }) {
  return (
    <Link
      to="/clients"
      search={list}
      className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Back to clients
    </Link>
  );
}

function ClientDetailsLoader({ id, list }: { id: number; list: ClientsPageParams }) {
  const resource = useApiResource((signal) => clientsApi.get(id, signal), id);
  return <ClientDetailsContent resource={resource} back={<BackLink list={list} />} />;
}

export function ClientDetailsPage() {
  const { clientId } = route.useParams();
  const list = route.useSearch();
  const id = parseClientId(clientId);

  return (
    <div className="grid gap-4">
      <BackLink list={list} />
      {id === null ? (
        // Not a possible client id: no request is made.
        <ClientNotFound back={<BackLink list={list} />} />
      ) : (
        // Keyed by id: moving from one client to another starts clean instead of showing the old card.
        <ClientDetailsLoader key={id} id={id} list={list} />
      )}
    </div>
  );
}
