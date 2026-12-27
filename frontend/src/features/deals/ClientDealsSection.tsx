import { useMemo, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { ClientDealsCard } from '@/features/deals/ClientDealsCard';
import {
  describeResult,
  type CreateResult,
  type PageMessage,
} from '@/features/deals/create-deal-result';
import { CreateDealDialog } from '@/features/deals/CreateDealDialog';
import { toPicked } from '@/features/deals/deal-client-picker';
import { DEALS_PAGE_DEFAULTS, dealsOfClient } from '@/features/deals/deals-query';
import type { Client } from '@/lib/api/endpoints/clients';
import { dealsApi } from '@/lib/api/endpoints/deals';
import { useApiResource } from '@/lib/use-api-resource';

const NOTICE_ID = 'client-deals-notice';

// The deals of one client. The API has no filter by client, so the whole list is loaded and cut
// down here, as the Deals page does. Mounted by the page only once the client has loaded.
export function ClientDealsSection({ client }: { client: Client }) {
  const all = useApiResource((signal) => dealsApi.list(signal));
  const deals = useMemo(
    () => all.data && dealsOfClient(all.data, client.id),
    [all.data, client.id],
  );
  const [notice, setNotice] = useState<(PageMessage & { key: number }) | null>(null);

  // The Deals page filtered to this client. It travels with the links to a deal, so "Back to deals"
  // there shows the deals of this client.
  const list = { ...DEALS_PAGE_DEFAULTS, client: client.id };
  const dealLink = (id: number, className: string, children: ReactNode) => (
    <Link to="/deals/$dealId" params={{ dealId: String(id) }} search={list} className={className}>
      {children}
    </Link>
  );

  const onSettled = (result: CreateResult) => {
    const message = describeResult(result, list);
    setNotice((previous) => ({ ...message, key: (previous?.key ?? 0) + 1 }));
    if (result.notice.refresh) all.reload();
  };

  return (
    <ClientDealsCard
      resource={{ ...all, data: deals }}
      action={
        <CreateDealDialog
          client={toPicked(client)}
          onSettled={onSettled}
          focusAfterSettled={() => document.getElementById(NOTICE_ID)}
        />
      }
      notice={
        notice && (
          <ActionNotice
            key={notice.key}
            id={NOTICE_ID}
            tone={notice.tone}
            message={notice.message}
            link={
              notice.openDealId !== null
                ? dealLink(
                    notice.openDealId,
                    'font-medium underline underline-offset-2',
                    'Open deal',
                  )
                : undefined
            }
            onDismiss={() => setNotice(null)}
          />
        )
      }
      titleLink={(deal, children) =>
        dealLink(
          deal.id,
          'rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          children,
        )
      }
      allLink={(children) => (
        <Link
          to="/deals"
          search={list}
          className="rounded-sm font-medium underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {children}
        </Link>
      )}
    />
  );
}
