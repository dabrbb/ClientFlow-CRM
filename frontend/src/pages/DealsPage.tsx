import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PageSize } from '@/features/clients/clients-query';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { CreateDealDialog } from '@/features/deals/CreateDealDialog';
import { describeResult, type CreateResult } from '@/features/deals/create-deal-result';
import { DealsContent } from '@/features/deals/DealsContent';
import { DealsToolbar } from '@/features/deals/DealsToolbar';
import {
  canClearFilters,
  clientOptions,
  cleared,
  filterDeals,
  sortToggle,
  withClient,
  withLimit,
  withSearch,
  withStage,
  type DealSort,
  type StageFilter,
} from '@/features/deals/deals-query';
import { dealsApi } from '@/lib/api/endpoints/deals';
import { useAuth } from '@/lib/auth/use-auth';
import { formatCount } from '@/lib/format';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/deals');

const NOTICE_ID = 'deals-notice';

interface PageNotice {
  tone: 'success' | 'error' | 'warning';
  message: string;
  /** The deal the message links to; the link carries the list state the page has now. */
  openDealId: number | null;
  key: number;
}

export function DealsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const params = route.useSearch();
  const navigate = route.useNavigate();

  // One request for the whole list: the search, filters, sort and page are the URL's state, applied
  // in the browser, so changing them never asks the API again.
  const resource = useApiResource((signal) => dealsApi.list(signal));
  const deals = resource.data;

  const clients = useMemo(() => clientOptions(deals ?? [], params.client), [deals, params.client]);

  const [notice, setNotice] = useState<PageNotice | null>(null);
  const noticeCount = useRef(0);

  // The answer to "Create deal" arrives later: it must read the list and its URL state as they are by then.
  const latest = useRef({ params, reload: resource.reload });
  useEffect(() => {
    latest.current = { params, reload: resource.reload };
  });

  // A created deal, and an outcome that does not say whether it was created, both load the list once.
  // The page is not changed: the list stays where it is, and the message says if the new deal is
  // hidden by the search or filters.
  const onCreateSettled = (result: CreateResult) => {
    const { params: current, reload } = latest.current;
    const message = describeResult(result, current);
    noticeCount.current += 1;
    setNotice({ ...message, key: noticeCount.current });
    if (result.notice.refresh) reload();
  };

  const matching = deals === null ? null : filterDeals(deals, params).length;

  // Each change is a history entry: Back undoes it. What is listed starts again from page 1.
  const onSort = (column: DealSort) =>
    void navigate({ search: (prev) => ({ ...prev, ...sortToggle(prev, column), page: 1 }) });
  const onSortChoice = (choice: { sort: DealSort; order: 'asc' | 'desc' }) =>
    void navigate({
      search: (prev) => ({ ...prev, sort: choice.sort, order: choice.order, page: 1 }),
    });
  const onPage = (page: number) => void navigate({ search: (prev) => ({ ...prev, page }) });
  const onSearch = (search: string) =>
    void navigate({ search: (prev) => withSearch(prev, search) });
  const onStage = (stage: StageFilter | undefined) =>
    void navigate({ search: (prev) => withStage(prev, stage) });
  const onClient = (client: number | undefined) =>
    void navigate({ search: (prev) => withClient(prev, client) });
  const onLimit = (limit: PageSize) => void navigate({ search: (prev) => withLimit(prev, limit) });
  const onClear = () => void navigate({ search: (prev) => cleared(prev) });

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Deals</h2>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? 'All deals of active clients' : 'Deals of the clients assigned to you'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {deals !== null && matching !== null && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground tabular-nums">
                {formatCount(matching)}
              </span>
              {matching !== deals.length && ` of ${formatCount(deals.length)}`}{' '}
              {deals.length === 1 ? 'deal' : 'deals'}
            </p>
          )}
          <CreateDealDialog
            isAdmin={isAdmin}
            poolLink={
              <Link to="/clients/pool" className="font-medium underline underline-offset-2">
                Client pool
              </Link>
            }
            onSettled={onCreateSettled}
            focusAfterSettled={() => document.getElementById(NOTICE_ID)}
          />
        </div>
      </div>

      {notice && (
        <ActionNotice
          key={notice.key}
          id={NOTICE_ID}
          tone={notice.tone}
          message={notice.message}
          link={
            notice.openDealId !== null ? (
              <Link
                to="/deals/$dealId"
                params={{ dealId: String(notice.openDealId) }}
                search={params}
                className="font-medium underline underline-offset-2"
              >
                Open deal
              </Link>
            ) : undefined
          }
          onDismiss={() => setNotice(null)}
        />
      )}

      <DealsToolbar
        params={params}
        clients={clients}
        canClear={canClearFilters(params)}
        onSearch={onSearch}
        onStage={onStage}
        onClient={onClient}
        onSort={onSortChoice}
        onLimit={onLimit}
        onClear={onClear}
      />

      <DealsContent
        resource={resource}
        params={params}
        isAdmin={isAdmin}
        onSort={onSort}
        onPage={onPage}
        onClear={onClear}
        titleLink={(deal, children) => (
          // The list state travels with the link, so "Back to deals" restores this exact view.
          <Link
            to="/deals/$dealId"
            params={{ dealId: String(deal.id) }}
            search={params}
            className="block rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {children}
          </Link>
        )}
        clientLink={(client, children) => (
          <Link
            to="/clients/$clientId"
            params={{ clientId: String(client.id) }}
            className="block rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {children}
          </Link>
        )}
      />
    </div>
  );
}
