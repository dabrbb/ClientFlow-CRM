import { Button } from '@/components/ui/button';
import { ClientsPagination } from '@/features/clients/ClientsPagination';
import { ListCard } from '@/features/clients/ListCard';
import {
  DealsTable,
  DealsTableSkeleton,
  type ClientLinkRenderer,
  type TitleLinkRenderer,
} from '@/features/deals/DealsTable';
import { buildView, type DealSort, type DealsPageParams } from '@/features/deals/deals-query';
import type { Deal } from '@/lib/api/endpoints/deals';
import type { ApiResource } from '@/lib/use-api-resource';
import { cn } from '@/lib/utils';

const EMPTY_MESSAGES = {
  admin: 'There are no deals yet.',
  manager: 'There are no deals on your clients yet.',
} as const;

// The body of the Deals page for one load: skeleton, error with a retry, empty message, nothing
// matching the filters, a page that does not exist, or the table with its pagination. It takes the
// resource and the page state as props and holds no hooks, so each state can be rendered alone.
// The API sends every deal at once, so the search, filters, sort and page are applied right here.
export function DealsContent({
  resource,
  params,
  isAdmin,
  onSort,
  onPage,
  onClear,
  clientLink,
  titleLink,
}: {
  resource: Pick<ApiResource<Deal[]>, 'status' | 'data' | 'error' | 'reload'>;
  params: DealsPageParams;
  isAdmin: boolean;
  onSort: (column: DealSort) => void;
  onPage: (page: number) => void;
  onClear?: () => void;
  /** Wraps a client's name in a link (see DealsTable). */
  clientLink?: ClientLinkRenderer;
  /** Wraps a deal's title in a link (see DealsTable). */
  titleLink?: TitleLinkRenderer;
}) {
  const refreshing = resource.status === 'loading' && resource.data !== null;

  return (
    <ListCard resource={resource} loadingLabel="Loading deals" skeleton={<DealsTableSkeleton />}>
      {(deals) => {
        const view = buildView(deals, params);

        if (view.rows.length > 0) {
          return (
            <>
              <div className={cn('transition-opacity', refreshing && 'opacity-60')}>
                <DealsTable
                  deals={view.rows}
                  sorting={params}
                  onSort={onSort}
                  clientLink={clientLink}
                  titleLink={titleLink}
                />
              </div>
              <ClientsPagination
                meta={{ page: view.page, limit: view.limit, total: view.total, pages: view.pages }}
                page={params.page}
                onPage={onPage}
              />
            </>
          );
        }
        if (view.total > 0) {
          // Deals match, but not on this page (an edited URL, or the filters narrowed the list).
          return (
            <div className="grid gap-3 p-6">
              <p className="text-sm">This page does not exist.</p>
              <div>
                <Button variant="outline" size="sm" onClick={() => onPage(Math.max(view.pages, 1))}>
                  Go to the last page
                </Button>
              </div>
            </div>
          );
        }
        if (view.all > 0) {
          return (
            <div className="grid gap-3 p-6">
              <p className="text-sm text-muted-foreground">
                No deals match your search or filters.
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
