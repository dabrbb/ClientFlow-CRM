import { getRouteApi, Link } from '@tanstack/react-router';
import { ClientsTabs } from '@/features/clients/ClientsTabs';
import { ClientsToolbar } from '@/features/clients/ClientsToolbar';
import { ClientsContent } from '@/features/clients/ClientsContent';
import {
  canClearFilters,
  cleared,
  hasFilters,
  sortToggle,
  toApiParams,
  withLimit,
  withSearch,
  withStatus,
  type PageSize,
} from '@/features/clients/clients-query';
import { clientsApi, type ClientSort, type ClientStatus } from '@/lib/api/endpoints/clients';
import { useAuth } from '@/lib/auth/use-auth';
import { formatCount } from '@/lib/format';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/clients');

export function ClientsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const params = route.useSearch();
  const navigate = route.useNavigate();

  // The request is the URL's state; a new URL is a new key, which cancels the old request and
  // makes its late answer count for nothing.
  const query = toApiParams(params);
  const resource = useApiResource(
    (signal) => clientsApi.list(query, signal),
    JSON.stringify(query),
  );
  const total = resource.data?.meta.total;

  const onSort = (column: ClientSort) => {
    // A new order starts from the first page. Each change is a history entry: Back undoes it.
    void navigate({ search: (prev) => ({ ...prev, ...sortToggle(prev, column), page: 1 }) });
  };
  const onPage = (page: number) => {
    void navigate({ search: (prev) => ({ ...prev, page }) });
  };
  // Every change of what is listed starts again from the first page; the sort is kept.
  const onSearch = (search: string) =>
    void navigate({ search: (prev) => withSearch(prev, search) });
  const onStatus = (status: ClientStatus | undefined) =>
    void navigate({ search: (prev) => withStatus(prev, status) });
  const onLimit = (limit: PageSize) => void navigate({ search: (prev) => withLimit(prev, limit) });
  const onClear = () => void navigate({ search: (prev) => cleared(prev) });
  const filtered = hasFilters(params);
  const canClear = canClearFilters(params);

  return (
    <div className="grid gap-6">
      <ClientsTabs />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Clients</h2>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? 'All active clients, including the pool' : 'Clients assigned to you'}
          </p>
        </div>
        {total !== undefined && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{formatCount(total)}</span>{' '}
            {total === 1 ? 'client' : 'clients'}
          </p>
        )}
      </div>

      <ClientsToolbar
        params={params}
        canClear={canClear}
        onSearch={onSearch}
        onStatus={onStatus}
        onLimit={onLimit}
        onClear={onClear}
      />

      <ClientsContent
        resource={resource}
        isAdmin={isAdmin}
        page={params.page}
        sorting={params}
        onSort={onSort}
        onPage={onPage}
        filtered={filtered}
        onClear={onClear}
        nameLink={(client, children) => (
          // The list state travels with the link, so "Back to clients" restores this exact view.
          <Link
            to="/clients/$clientId"
            params={{ clientId: String(client.id) }}
            search={params}
            className="block rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {children}
          </Link>
        )}
      />
    </div>
  );
}
