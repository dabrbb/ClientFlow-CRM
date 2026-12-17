import { Button } from '@/components/ui/button';
import {
  ArchivedTable,
  ArchivedTableSkeleton,
  type ArchivedRestoreControl,
} from '@/features/clients/ArchivedTable';
import { ClientsPagination } from '@/features/clients/ClientsPagination';
import { ListCard } from '@/features/clients/ListCard';
import type { ClientsPage } from '@/lib/api/endpoints/clients';
import type { ApiResource } from '@/lib/use-api-resource';
import { cn } from '@/lib/utils';

export const ARCHIVED_EMPTY_MESSAGE = 'No archived clients.';

// The body of the Archived page: skeleton, error with a retry, empty, a page past the end, or the
// table with its pagination. It holds no hooks, so each state can be rendered alone.
export function ArchivedContent({
  resource,
  page,
  onPage,
  restore,
}: {
  resource: Pick<ApiResource<ClientsPage>, 'status' | 'data' | 'error' | 'reload'>;
  page: number;
  onPage: (page: number) => void;
  /** The Restore buttons of the rows; without it the rows are plain text. */
  restore?: ArchivedRestoreControl;
}) {
  const refreshing = resource.status === 'loading' && resource.data !== null;

  return (
    <ListCard
      resource={resource}
      loadingLabel="Loading archived clients"
      skeleton={<ArchivedTableSkeleton withActions={restore !== undefined} />}
    >
      {(data) => {
        if (data.data.length > 0) {
          return (
            <>
              <div className={cn('transition-opacity', refreshing && 'opacity-60')}>
                <ArchivedTable clients={data.data} restore={restore} />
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
        return <p className="p-6 text-sm text-muted-foreground">{ARCHIVED_EMPTY_MESSAGE}</p>;
      }}
    </ListCard>
  );
}
