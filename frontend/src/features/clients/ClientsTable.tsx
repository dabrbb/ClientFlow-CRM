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
import { StatusBadge } from '@/features/clients/StatusBadge';
import type { Client, ClientSort, SortOrder } from '@/lib/api/endpoints/clients';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

// Narrow screens keep Name, Status and Created; Email appears from md, Phone from lg.
// `table-fixed` plus truncation keeps a long value inside its column instead of widening the page.
const COLUMNS = {
  name: '',
  status: 'w-[84px] sm:w-28',
  email: 'hidden w-[28%] md:table-cell',
  phone: 'hidden w-40 lg:table-cell',
  created: 'w-[104px] sm:w-32',
} as const;

function Text({ value }: { value: string | null }) {
  return value ? (
    <span className="block truncate" title={value}>
      {value}
    </span>
  ) : (
    <EmptyValue />
  );
}

export interface SortState {
  sort: ClientSort;
  order: SortOrder;
}

function Head({ sorting, onSort }: { sorting?: SortState; onSort?: (column: ClientSort) => void }) {
  return (
    <TableHeader>
      <TableRow>
        {sorting && onSort ? (
          <SortableHead
            column="name"
            label="Name"
            className={COLUMNS.name}
            sorting={sorting}
            onSort={onSort}
          />
        ) : (
          <TableHead className={COLUMNS.name}>Name</TableHead>
        )}
        <TableHead className={COLUMNS.status}>Status</TableHead>
        <TableHead className={COLUMNS.email}>Email</TableHead>
        <TableHead className={COLUMNS.phone}>Phone</TableHead>
        {sorting && onSort ? (
          <SortableHead
            column="createdAt"
            label="Created"
            className={COLUMNS.created}
            sorting={sorting}
            onSort={onSort}
          />
        ) : (
          <TableHead className={COLUMNS.created}>Created</TableHead>
        )}
      </TableRow>
    </TableHeader>
  );
}

// The name is the only link of a row. The page passes `nameLink` (it knows the list state the link
// must carry); without it the name is plain text, so the table renders with no router.
export function ClientsTable({
  clients,
  sorting,
  onSort,
  nameLink,
}: {
  clients: readonly Client[];
  sorting: SortState;
  onSort: (column: ClientSort) => void;
  nameLink?: (client: Client, children: ReactNode) => ReactNode;
}) {
  return (
    <Table className="table-fixed">
      <Head sorting={sorting} onSort={onSort} />
      <TableBody>
        {clients.map((client) => (
          <TableRow key={client.id}>
            <TableCell className={cn(COLUMNS.name, 'font-medium')}>
              {(() => {
                const name = (
                  <span className="block truncate" title={client.name}>
                    {client.name}
                  </span>
                );
                return nameLink ? nameLink(client, name) : name;
              })()}
            </TableCell>
            <TableCell className={COLUMNS.status}>
              <StatusBadge status={client.status} />
            </TableCell>
            <TableCell className={COLUMNS.email}>
              <Text value={client.email} />
            </TableCell>
            <TableCell className={COLUMNS.phone}>
              <Text value={client.phone} />
            </TableCell>
            <TableCell className={cn(COLUMNS.created, 'text-muted-foreground')}>
              <span className="block truncate">{formatDate(client.createdAt)}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function ClientsTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <Table className="table-fixed">
      <Head />
      <TableBody>
        {Array.from({ length: rows }, (_, index) => (
          <TableRow key={index}>
            <TableCell className={COLUMNS.name}>
              <Skeleton className="h-4 w-3/4" />
            </TableCell>
            <TableCell className={COLUMNS.status}>
              <Skeleton className="h-5 w-16 rounded-full" />
            </TableCell>
            <TableCell className={COLUMNS.email}>
              <Skeleton className="h-4 w-3/4" />
            </TableCell>
            <TableCell className={COLUMNS.phone}>
              <Skeleton className="h-4 w-24" />
            </TableCell>
            <TableCell className={COLUMNS.created}>
              <Skeleton className="h-4 w-16" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
