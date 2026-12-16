import { useEffect, useRef, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { ClientsTabs } from '@/features/clients/ClientsTabs';
import { CreateClientDialog } from '@/features/clients/CreateClientDialog';
import { PoolContent } from '@/features/clients/PoolContent';
import { claimNotice, pageAfterClaim } from '@/features/clients/pool-claim';
import { pageAfterCreate } from '@/features/clients/client-form';
import type { CreateClientNotice } from '@/features/clients/create-client-notice';
import { toPoolApiParams } from '@/features/clients/pool-query';
import { poolApi, type PoolClient } from '@/lib/api/endpoints/pool';
import { useAuth } from '@/lib/auth/use-auth';
import { formatCount } from '@/lib/format';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/clients/pool');

const NOTICE_ID = 'pool-notice';

interface PageNotice {
  tone: 'success' | 'error' | 'warning';
  message: string;
  link: boolean;
  key: number;
}

export function PoolPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const params = route.useSearch();
  const navigate = route.useNavigate();

  // A new URL is a new key: the request in flight is canceled and its late answer counts for nothing.
  const query = toPoolApiParams(params);
  const resource = useApiResource((signal) => poolApi.list(query, signal), JSON.stringify(query));
  const total = resource.data?.meta.total;

  const claim = useApiAction((client: PoolClient) => poolApi.claim(client.id));
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const noticeCount = useRef(0);

  // The answer to a claim arrives later: it must read the page and the list as they are by then.
  const latest = useRef({
    page: params.page,
    limit: params.limit,
    meta: resource.data?.meta,
    reload: resource.reload,
  });
  useEffect(() => {
    latest.current = {
      page: params.page,
      limit: params.limit,
      meta: resource.data?.meta,
      reload: resource.reload,
    };
  });

  const goToPage = (page: number) => {
    void navigate({ search: (prev) => ({ ...prev, page }) });
  };

  const onClaim = async (client: PoolClient) => {
    const outcome = await claim.run(client);
    if (outcome === null) return;

    const result = claimNotice(outcome, client.name);
    noticeCount.current += 1;
    setNotice({ ...result, key: noticeCount.current });

    if (!result.refresh) return;
    const { page, meta, reload } = latest.current;
    // After a success the pool is one smaller: if this page is gone, go to the last one instead of
    // reloading a page that does not exist any more. Any other reload keeps the page.
    const target = outcome.ok && meta ? pageAfterClaim(meta, page) : page;
    if (target !== page) goToPage(target);
    else reload();
  };

  // After "New client" ends: say what happened, and load the pool again with one request. A created
  // client goes last (the pool is oldest first), so go to the last page it makes, or stay and reload
  // when that is this page. An unknown outcome (the client may or may not exist) only reloads here.
  const onCreateSettled = (result: CreateClientNotice) => {
    noticeCount.current += 1;
    setNotice({
      tone: result.tone,
      message: result.message,
      link: false,
      key: noticeCount.current,
    });

    if (!result.refresh) return;
    const { page, limit, meta, reload } = latest.current;
    const target = result.outcome === 'created' && meta ? pageAfterCreate(meta, limit) : page;
    if (target !== page) goToPage(target);
    else reload();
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {total !== undefined && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground tabular-nums">{formatCount(total)}</span>{' '}
              {total === 1 ? 'client' : 'clients'}
            </p>
          )}
          {isAdmin && (
            <CreateClientDialog
              onSettled={onCreateSettled}
              focusAfterSettled={() => document.getElementById(NOTICE_ID)}
            />
          )}
        </div>
      </div>

      {notice && (
        <ActionNotice
          key={notice.key}
          id={NOTICE_ID}
          tone={notice.tone}
          message={notice.message}
          link={
            notice.link ? (
              <Link to="/clients" className="font-medium underline underline-offset-2">
                My clients
              </Link>
            ) : undefined
          }
          onDismiss={() => setNotice(null)}
        />
      )}

      <PoolContent
        resource={resource}
        page={params.page}
        onPage={goToPage}
        claim={{
          pendingId: claim.pending ? (claim.arg?.id ?? null) : null,
          onClaim: (client) => void onClaim(client),
        }}
      />
    </div>
  );
}
