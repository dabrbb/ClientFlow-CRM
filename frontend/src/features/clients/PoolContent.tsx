import { Button } from '@/components/ui/button';
import { ClientsPagination } from '@/features/clients/ClientsPagination';
import { ListCard } from '@/features/clients/ListCard';
import { PoolTable, PoolTableSkeleton, type PoolClaimControl } from '@/features/clients/PoolTable';
import type { PoolPage } from '@/lib/api/endpoints/pool';
import type { ApiResource } from '@/lib/use-api-resource';
import { cn } from '@/lib/utils';

export const POOL_EMPTY_MESSAGE = 'The pool is empty. Every client is taken.';

// The body of the Pool page: the same states as the Clients list (skeleton, error with a retry,
// empty, a page past the end, the table with its pagination), for the same people whatever their
// role. It holds no hooks, so each state can be rendered alone.
export function PoolContent({
  resource,
  page,
  onPage,
  claim,
}: {
  resource: Pick<ApiResource<PoolPage>, 'status' | 'data' | 'error' | 'reload'>;
  page: number;
  onPage: (page: number) => void;
  /** The Claim buttons of the rows; without it the rows are plain text. */
  claim?: PoolClaimControl;
}) {
  const refreshing = resource.status === 'loading' && resource.data !== null;

  return (
    <ListCard resource={resource} loadingLabel="Loading the pool" skeleton={<PoolTableSkeleton />}>
      {(data) => {
        if (data.data.length > 0) {
          return (
            <>
              <div className={cn('transition-opacity', refreshing && 'opacity-60')}>
                <PoolTable clients={data.data} claim={claim} />
              </div>
              <ClientsPagination
                meta={data.meta}
                page={page}
                loading={refreshing}
                onPage={onPage}
              />
            </>
          );
        }
        if (data.meta.total > 0) {
          return (
            <div className="grid gap-3 p-6">
              <p className="text-sm">This page does not exist.</p>
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onPage(Math.max(data.meta.pages, 1))}
                >
                  Go to the last page
                </Button>
              </div>
            </div>
          );
        }
        return <p className="p-6 text-sm text-muted-foreground">{POOL_EMPTY_MESSAGE}</p>;
      }}
    </ListCard>
  );
}
