import { getRouteApi } from '@tanstack/react-router';
import { ClientsTabs } from '@/features/clients/ClientsTabs';
import { PoolContent } from '@/features/clients/PoolContent';
import { toPoolApiParams } from '@/features/clients/pool-query';
import { poolApi } from '@/lib/api/endpoints/pool';
import { formatCount } from '@/lib/format';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/clients/pool');

export function PoolPage() {
  const params = route.useSearch();
  const navigate = route.useNavigate();

  // A new URL is a new key: the request in flight is canceled and its late answer counts for nothing.
  const query = toPoolApiParams(params);
  const resource = useApiResource((signal) => poolApi.list(query, signal), JSON.stringify(query));
  const total = resource.data?.meta.total;

  const onPage = (page: number) => {
    void navigate({ search: (prev) => ({ ...prev, page }) });
  };

  return (
    <div className="grid gap-6">
      <ClientsTabs />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Client pool</h2>
          <p className="text-sm text-muted-foreground">
            Clients nobody works with yet. Contact details stay hidden until a client is taken.
          </p>
        </div>
        {total !== undefined && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{formatCount(total)}</span>{' '}
            {total === 1 ? 'client' : 'clients'}
          </p>
        )}
      </div>

      <PoolContent resource={resource} page={params.page} onPage={onPage} />
    </div>
  );
}
