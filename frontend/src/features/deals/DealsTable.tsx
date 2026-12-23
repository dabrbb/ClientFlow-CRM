import type { ReactNode } from 'react';
import { EmptyValue, SortableHead } from '@/components/table-parts';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StageBadge } from '@/features/deals/StageBadge';
import type { DealSort, DealsPageParams } from '@/features/deals/deals-query';
import type { Deal } from '@/lib/api/endpoints/deals';
import { formatAmount, formatDate, formatDueDate } from '@/lib/format';
import { cn } from '@/lib/utils';

// The columns appear as the screen grows: the title and the stage are always there; the client
// moves from a line under the title to its own column at md, and the amount from that line to its
// column at sm. `table-fixed` plus truncation keeps a long value inside its column.
const COLUMNS = {
  title: '',
  client: 'hidden w-[22%] md:table-cell',
  stage: 'w-[104px] sm:w-32',
  value: 'hidden w-28 text-right sm:table-cell',
  close: 'hidden w-32 xl:table-cell',
  created: 'hidden w-32 md:table-cell',
} as const;

export type TitleLinkRenderer = (deal: Deal, children: ReactNode) => ReactNode;
export type ClientLinkRenderer = (client: Deal['client'], children: ReactNode) => ReactNode;

export interface DealsSortState {
  sort: DealSort;
  order: DealsPageParams['order'];
}

function Head({
  sorting,
  onSort,
}: {
  sorting?: DealsSortState;
  onSort?: (column: DealSort) => void;
}) {
  const sortable = (column: DealSort, label: string, className: string) =>
    sorting && onSort ? (
      <SortableHead
        column={column}
        label={label}
        className={className}
        sorting={sorting}
        onSort={onSort}
      />
    ) : (
      <TableHead className={className}>{label}</TableHead>
    );

  return (
    <TableHeader>
      <TableRow>
        {sortable('title', 'Title', COLUMNS.title)}
        <TableHead className={COLUMNS.client}>Client</TableHead>
        <TableHead className={COLUMNS.stage}>Stage</TableHead>
        {sortable('value', 'Value', COLUMNS.value)}
        {sortable('expectedCloseDate', 'Close date', COLUMNS.close)}
        {sortable('createdAt', 'Created', COLUMNS.created)}
      </TableRow>
    </TableHeader>
  );
}

// The client's name, as a link when the page passes `clientLink` (it knows the router); without it
// the name is plain text, so the table renders with no router.
function ClientName({
  client,
  clientLink,
}: {
  client: Deal['client'];
  clientLink?: ClientLinkRenderer;
}) {
  const name = (
    <span className="block truncate" title={client.name}>
      {client.name}
    </span>
  );
  return <>{clientLink ? clientLink(client, name) : name}</>;
}

export function DealsTable({
  deals,
  sorting,
  onSort,
  clientLink,
  titleLink,
}: {
  deals: readonly Deal[];
  sorting: DealsSortState;
  onSort: (column: DealSort) => void;
  clientLink?: ClientLinkRenderer;
  /** Wraps a row's title in a link to the deal; without it the title is plain text. */
  titleLink?: TitleLinkRenderer;
}) {
  return (
    <Table className="table-fixed">
      <Head sorting={sorting} onSort={onSort} />
      <TableBody>
        {deals.map((deal) => (
          <TableRow key={deal.id}>
            <TableCell className={cn(COLUMNS.title, 'font-medium')}>
              {(() => {
                const title = (
                  <span className="block truncate" title={deal.title}>
                    {deal.title}
                  </span>
                );
                return titleLink ? titleLink(deal, title) : title;
              })()}
              {/* Below md the client has no column of its own, below sm the amount neither. */}
              <span className="mt-0.5 flex min-w-0 gap-1 text-xs font-normal text-muted-foreground md:hidden">
                <span className="min-w-0 truncate">
                  <ClientName client={deal.client} clientLink={clientLink} />
                </span>
                {deal.value !== null && (
                  <span className="shrink-0 tabular-nums sm:hidden">
                    · {formatAmount(deal.value)}
                  </span>
                )}
              </span>
            </TableCell>
            <TableCell className={COLUMNS.client}>
              <ClientName client={deal.client} clientLink={clientLink} />
            </TableCell>
            <TableCell className={COLUMNS.stage}>
              <StageBadge stage={deal.stage} />
            </TableCell>
            <TableCell className={cn(COLUMNS.value, 'tabular-nums')}>
              {deal.value === null ? <EmptyValue /> : formatAmount(deal.value)}
            </TableCell>
            <TableCell className={cn(COLUMNS.close, 'text-muted-foreground')}>
              {deal.expectedCloseDate === null ? (
                <EmptyValue />
              ) : (
                <span className="block truncate">{formatDueDate(deal.expectedCloseDate)}</span>
              )}
            </TableCell>
            <TableCell className={cn(COLUMNS.created, 'text-muted-foreground')}>
              <span className="block truncate">{formatDate(deal.createdAt)}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function DealsTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <Table className="table-fixed">
      <Head />
      <TableBody>
        {Array.from({ length: rows }, (_, index) => (
          <TableRow key={index}>
            <TableCell className={COLUMNS.title}>
              <Skeleton className="h-4 w-3/4" />
            </TableCell>
            <TableCell className={COLUMNS.client}>
              <Skeleton className="h-4 w-2/3" />
            </TableCell>
            <TableCell className={COLUMNS.stage}>
              <Skeleton className="h-5 w-16 rounded-full" />
            </TableCell>
            <TableCell className={COLUMNS.value}>
              <Skeleton className="ml-auto h-4 w-16" />
            </TableCell>
            <TableCell className={COLUMNS.close}>
              <Skeleton className="h-4 w-20" />
            </TableCell>
            <TableCell className={COLUMNS.created}>
              <Skeleton className="h-4 w-20" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
