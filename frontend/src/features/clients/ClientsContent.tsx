import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { ListCard } from '@/features/clients/ListCard';
import { ClientsPagination } from '@/features/clients/ClientsPagination';
import {
  ClientsTable,
  ClientsTableSkeleton,
  type SortState,
} from '@/features/clients/ClientsTable';
import type { ClientSort, ClientsPage } from '@/lib/api/endpoints/clients';
import type { ApiResource } from '@/lib/use-api-resource';
import { cn } from '@/lib/utils';

const EMPTY_MESSAGES = {
  admin: 'There are no clients yet.',
  manager: 'No clients are assigned to you yet.',
} as const;

// The body of the Clients page for one load: skeleton, error with a retry, empty message, a page
// that does not exist, or the table with its pagination. It takes the resource and the page state
// as props and holds no hooks, so each state can be rendered alone.
export function ClientsContent({
  resource,
  isAdmin,
  page,
  sorting,
  onSort,
  onPage,
  filtered = false,
  onClear,
  nameLink,
}: {
  resource: Pick<ApiResource<ClientsPage>, 'status' | 'data' | 'error' | 'reload'>;
  isAdmin: boolean;
  page: number;
  sorting: SortState;
  onSort: (column: ClientSort) => void;
  onPage: (page: number) => void;
  /** A search or a status is applied, so an empty result may just mean "nothing matches". */
  filtered?: boolean;
  onClear?: () => void;
  /** Wraps a row's name in a link (see ClientsTable). */
  nameLink?: ComponentProps<typeof ClientsTable>['nameLink'];
}) {
  const refreshing = resource.status === 'loading' && resource.data !== null;

  return (
    <ListCard
      resource={resource}
      loadingLabel="Loading clients"
      skeleton={<ClientsTableSkeleton />}
    >
      {(data) => {
        if (data.data.length > 0) {
          return (
            <>
              <div className={cn('transition-opacity', refreshing && 'opacity-60')}>
                <ClientsTable
                  clients={data.data}
                  sorting={sorting}
                  onSort={onSort}
                  nameLink={nameLink}
                />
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
          // Rows exist, but not on this page (an edited URL, or the list shrank).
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
        if (filtered) {
          return (
            <div className="grid gap-3 p-6">
              <p className="text-sm text-muted-foreground">
                No clients match your search or filters.
              </p>
              {onClear && (
                <div>
                  <Button variant="outline" size="sm" onClick={onClear}>
                    Clear filters
                  </Button>
                </div>
              )}
            </div>
          );
        }
        return (
          <p className="p-6 text-sm text-muted-foreground">
            {isAdmin ? EMPTY_MESSAGES.admin : EMPTY_MESSAGES.manager}
          </p>
        );
      }}
    </ListCard>
  );
}
