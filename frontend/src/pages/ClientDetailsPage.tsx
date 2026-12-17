import { ArrowLeft } from 'lucide-react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ClientDetailsContent, ClientNotFound } from '@/features/clients/ClientDetailsContent';
import { EditableClientCard } from '@/features/clients/EditableClientCard';
import { ClientManagersCard } from '@/features/clients/ClientManagersCard';
import { parseClientId } from '@/features/clients/client-id';
import type { ClientsPageParams } from '@/features/clients/clients-query';
import { clientsApi, type Client } from '@/lib/api/endpoints/clients';
import { useAuth } from '@/lib/auth/use-auth';
import { useState } from 'react';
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

// Mounted only once the client has loaded, so its request starts then: a client that is missing,
// not visible or failing never causes a managers request. It has its own state, so a failure here
// stays inside its card.
function ClientManagersSection({ id }: { id: number }) {
  const { user } = useAuth();
  const managers = useApiResource((signal) => clientsApi.managers(id, signal), id);
  return <ClientManagersCard resource={managers} isAdmin={user?.role === 'ADMIN'} />;
}

function ClientDetailsLoader({ id, list }: { id: number; list: ClientsPageParams }) {
  const resource = useApiResource((signal) => clientsApi.get(id, signal), id);
  // The client as the API returned it after a save: shown instead of the first load, with no
  // second request. The loader is keyed by id, so it never carries over to another client.
  const [saved, setSaved] = useState<Client | null>(null);
  const shown = { ...resource, data: saved ?? resource.data };
  return (
    <>
      <ClientDetailsContent
        resource={shown}
        back={<BackLink list={list} />}
        renderCard={(client) => <EditableClientCard client={client} onSaved={setSaved} />}
      />
      {/* The loader is keyed by id, so another client never inherits this section's old list. */}
      {resource.data !== null && <ClientManagersSection id={id} />}
    </>
  );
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
