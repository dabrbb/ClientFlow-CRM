import { getRouteApi } from '@tanstack/react-router';
import { ArchivedContent } from '@/features/clients/ArchivedContent';
import { toArchivedApiParams } from '@/features/clients/archived-query';
import { ClientsTabs } from '@/features/clients/ClientsTabs';
import { clientsApi } from '@/lib/api/endpoints/clients';
import { formatCount } from '@/lib/format';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/clients/archived');

// ADMIN only: the route wraps it in RequireRole, so a manager never mounts this page and never
// sends the request (the API would answer 403 anyway).
export function ArchivedPage() {
  const params = route.useSearch();
  const navigate = route.useNavigate();

  // A new URL is a new key: the request in flight is canceled and its late answer counts for nothing.
  const query = toArchivedApiParams(params);
  const resource = useApiResource(
    (signal) => clientsApi.listArchived(query, signal),
    JSON.stringify(query),
  );
  const total = resource.data?.meta.total;

  const goToPage = (page: number) => {
    void navigate({ search: (prev) => ({ ...prev, page }) });
  };

  return (
    <div className="grid gap-6">
      <ClientsTabs />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Archived clients</h2>
          <p className="text-sm text-muted-foreground">
            Clients taken out of work, most recently archived first. They are hidden from everyone,
            administrators included.
          </p>
        </div>
        {total !== undefined && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{formatCount(total)}</span>{' '}
            {total === 1 ? 'client' : 'clients'}
          </p>
        )}
      </div>

      <ArchivedContent resource={resource} page={params.page} onPage={goToPage} />
    </div>
  );
}
