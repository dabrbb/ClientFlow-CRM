import { useEffect, useRef, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { ArchivedContent } from '@/features/clients/ArchivedContent';
import { isPastEnd, lastPageOf, toArchivedApiParams } from '@/features/clients/archived-query';
import { ClientsTabs } from '@/features/clients/ClientsTabs';
import { pageAfterClaim } from '@/features/clients/pool-claim';
import { restoreNotice } from '@/features/clients/restore-client';
import { clientsApi, type Client } from '@/lib/api/endpoints/clients';
import { formatCount } from '@/lib/format';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/clients/archived');

const NOTICE_ID = 'archived-notice';

interface PageNotice {
  tone: 'success' | 'warning' | 'error';
  message: string;
  /** The restored client's id: its "Open client" link. */
  openId: number | null;
  key: number;
}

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

  const restore = useApiAction((client: Client) => clientsApi.restore(client.id));
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const noticeCount = useRef(0);
  // Set when the archive is read again after a restore whose effect was not known in advance (an
  // unknown outcome, a 404 or a 409). The restored client may have been the last row of the last
  // page, so that read can come back empty; then the page moves to the last one that exists, and
  // the empty answer is never shown as "This page does not exist". A page that is out of range for
  // any other reason (a typed URL) keeps its own message and button: this is set by a restore only,
  // and cleared by the next page change the user makes.
  const [afterRestore, setAfterRestore] = useState(false);
  const jumpedFor = useRef<unknown>(null);

  // The answer to a restore arrives later: it must read the page and the list as they are by then.
  const latest = useRef({ page: params.page, meta: resource.data?.meta, reload: resource.reload });
  useEffect(() => {
    latest.current = { page: params.page, meta: resource.data?.meta, reload: resource.reload };
  });

  const navigateTo = (page: number) => {
    void navigate({ search: (prev) => ({ ...prev, page }) });
  };
  const goToPage = (page: number) => {
    setAfterRestore(false);
    navigateTo(page);
  };

  // The answer that came back empty: leave it at once, to the last page that exists. Once per
  // answer, so the stale one that stays on screen while the next page loads cannot repeat it.
  const pastEnd = isPastEnd(resource.data);
  useEffect(() => {
    if (!afterRestore || !pastEnd || !resource.data) return;
    if (jumpedFor.current === resource.data) return;
    jumpedFor.current = resource.data;
    navigateTo(lastPageOf(resource.data.meta));
  });

  const onRestore = async (client: Client) => {
    const outcome = await restore.run(client);
    if (outcome === null) return;

    const result = restoreNotice(outcome, client.name);
    noticeCount.current += 1;
    setNotice({
      tone: result.tone,
      message: result.message,
      openId: result.link ? client.id : null,
      key: noticeCount.current,
    });

    if (!result.refresh) return;
    const { page, meta, reload } = latest.current;
    // After a success the archive is one smaller: if this page is gone, go to the last one instead of
    // reloading a page that does not exist any more. Any other reload keeps the page, one request.
    const target = result.outcome === 'restored' && meta ? pageAfterClaim(meta, page) : page;
    if (target !== page) goToPage(target);
    else {
      setAfterRestore(true);
      reload();
    }
  };

  return (
    <div className="grid gap-6">
      <ClientsTabs />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Archived clients</h2>
          <p className="text-sm text-muted-foreground">
            Clients taken out of work, most recently archived first. They are hidden from everyone,
            administrators included, until restored.
          </p>
        </div>
        {total !== undefined && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{formatCount(total)}</span>{' '}
            {total === 1 ? 'client' : 'clients'}
          </p>
        )}
      </div>

      {notice && (
        <ActionNotice
          key={notice.key}
          id={NOTICE_ID}
          tone={notice.tone}
          message={notice.message}
          link={
            notice.openId !== null ? (
              <Link
                to="/clients/$clientId"
                params={{ clientId: String(notice.openId) }}
                className="font-medium underline underline-offset-2"
              >
                Open client
              </Link>
            ) : undefined
          }
          onDismiss={() => setNotice(null)}
        />
      )}

      <ArchivedContent
        // While the page is being left, the empty answer stays hidden behind the skeleton.
        resource={
          afterRestore && pastEnd ? { ...resource, status: 'loading', data: null } : resource
        }
        page={params.page}
        onPage={goToPage}
        restore={{
          pendingId: restore.pending ? (restore.arg?.id ?? null) : null,
          onRestore: (client) => void onRestore(client),
        }}
      />
    </div>
  );
}
