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
import type { PoolClient } from '@/lib/api/endpoints/pool';
import { formatDate } from '@/lib/format';

// The pool card has no contacts (the API withholds them), so there are only three columns and
// nothing to hide on a narrow screen. `table-fixed` plus truncation keeps long names in their cell.
const COLUMNS = {
  name: '',
  status: 'w-[84px] sm:w-28',
  added: 'w-[104px] sm:w-32',
} as const;

function Head() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className={COLUMNS.name}>Name</TableHead>
        <TableHead className={COLUMNS.status}>Status</TableHead>
        <TableHead className={COLUMNS.added}>Added</TableHead>
      </TableRow>
    </TableHeader>
  );
}

// Rows are plain text: taking a client and opening its page come in later stages.
export function PoolTable({ clients }: { clients: readonly PoolClient[] }) {
  return (
    <Table className="table-fixed">
      <Head />
      <TableBody>
        {clients.map((client) => (
          <TableRow key={client.id}>
            <TableCell className="font-medium">
              <span className="block truncate" title={client.name}>
                {client.name}
              </span>
            </TableCell>
            <TableCell className={COLUMNS.status}>
              <StatusBadge status={client.status} />
            </TableCell>
            <TableCell className={`${COLUMNS.added} text-muted-foreground`}>
              <span className="block truncate">{formatDate(client.createdAt)}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function PoolTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <Table className="table-fixed">
      <Head />
      <TableBody>
        {Array.from({ length: rows }, (_, index) => (
          <TableRow key={index}>
            <TableCell>
              <Skeleton className="h-4 w-3/4" />
            </TableCell>
            <TableCell className={COLUMNS.status}>
              <Skeleton className="h-5 w-16 rounded-full" />
            </TableCell>
            <TableCell className={COLUMNS.added}>
              <Skeleton className="h-4 w-16" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
