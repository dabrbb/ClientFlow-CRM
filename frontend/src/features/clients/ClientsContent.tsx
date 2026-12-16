import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ClientsPagination } from '@/features/clients/ClientsPagination';
import {
  ClientsTable,
  ClientsTableSkeleton,
  type SortState,
} from '@/features/clients/ClientsTable';
import type { ClientSort, ClientsPage } from '@/lib/api/endpoints/clients';
import { getErrorMessage } from '@/lib/api/errors';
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
}) {
  const { status, data, error, reload } = resource;
  const refreshing = status === 'loading' && data !== null;

  let body;
  if (data !== null) {
    if (data.data.length > 0) {
      body = (
        <>
          <div className={cn('transition-opacity', refreshing && 'opacity-60')}>
            <ClientsTable clients={data.data} sorting={sorting} onSort={onSort} />
          </div>
          <ClientsPagination meta={data.meta} page={page} loading={refreshing} onPage={onPage} />
        </>
      );
    } else if (data.meta.total > 0) {
      // Rows exist, but not on this page (an edited URL, or the list shrank).
      body = (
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
    } else if (filtered) {
      body = (
        <div className="grid gap-3 p-6">
          <p className="text-sm text-muted-foreground">No clients match your search or filters.</p>
          {onClear && (
            <div>
              <Button variant="outline" size="sm" onClick={onClear}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      );
    } else {
      body = (
        <p className="p-6 text-sm text-muted-foreground">
          {isAdmin ? EMPTY_MESSAGES.admin : EMPTY_MESSAGES.manager}
        </p>
      );
    }
  } else if (status === 'error') {
    body = (
      <div className="grid gap-3 p-6" role="alert">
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
      <div role="status" aria-label="Loading clients">
        <ClientsTableSkeleton />
      </div>
    );
  }

  return (
    <Card className="min-w-0 gap-0 py-0" aria-busy={status === 'loading'}>
      {body}
    </Card>
  );
}
