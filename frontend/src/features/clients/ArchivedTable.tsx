import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import type { Client } from '@/lib/api/endpoints/clients';
import { formatDate } from '@/lib/format';

// The archive shows what identifies a client and when it left: no contacts, and no link, because an
// archived client cannot be opened (every client route answers 404 for it). `table-fixed` plus
// truncation keeps long names in their cell. Below `sm` Status and Archived leave their columns and
// appear as one compact line under the name.
const COLUMNS = {
  name: '',
  status: 'hidden w-28 sm:table-cell',
  archived: 'hidden w-32 sm:table-cell',
  added: 'hidden w-32 md:table-cell',
  actions: 'w-[7.5rem] text-right',
} as const;

export interface ArchivedRestoreControl {
  /** The client being restored right now, or null. While one is, every Restore button is off. */
  pendingId: number | null;
  onRestore: (client: Client) => void;
}

// `deletedAt` is null only for a client that is not archived, which this list never returns; a dash
// stands in rather than a wrong date.
const archivedOn = (client: Pick<Client, 'deletedAt'>) =>
  client.deletedAt ? formatDate(client.deletedAt) : '—';

function Head({ withActions }: { withActions: boolean }) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className={COLUMNS.name}>Name</TableHead>
        <TableHead className={COLUMNS.status}>Status</TableHead>
        <TableHead className={COLUMNS.archived}>Archived</TableHead>
        <TableHead className={COLUMNS.added}>Added</TableHead>
        {withActions && <TableHead className={COLUMNS.actions}>Actions</TableHead>}
      </TableRow>
    </TableHeader>
  );
}

function RestoreButton({ client, restore }: { client: Client; restore: ArchivedRestoreControl }) {
  const restoring = restore.pendingId === client.id;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={restore.pendingId !== null}
      aria-busy={restoring}
      aria-label={`${restoring ? 'Restoring' : 'Restore'} ${client.name}`}
      onClick={() => restore.onRestore(client)}
    >
      {restoring ? (
        <>
          <Loader2 className="animate-spin" aria-hidden="true" />
          Restoring…
        </>
      ) : (
        'Restore'
      )}
    </Button>
  );
}

// Without `restore` the rows are plain text.
export function ArchivedTable({
  clients,
  restore,
}: {
  clients: readonly Client[];
  restore?: ArchivedRestoreControl;
}) {
  return (
    <Table className="table-fixed">
      <Head withActions={restore !== undefined} />
      <TableBody>
        {clients.map((client) => (
          <TableRow key={client.id}>
            <TableCell className="font-medium">
              <span className="block truncate" title={client.name}>
                {client.name}
              </span>
              <span className="mt-1 flex items-center gap-2 text-xs font-normal text-muted-foreground sm:hidden">
                <StatusBadge status={client.status} />
                <span className="truncate">Archived {archivedOn(client)}</span>
              </span>
            </TableCell>
            <TableCell className={COLUMNS.status}>
              <StatusBadge status={client.status} />
            </TableCell>
            <TableCell className={`${COLUMNS.archived} text-muted-foreground`}>
              <span className="block truncate">{archivedOn(client)}</span>
            </TableCell>
            <TableCell className={`${COLUMNS.added} text-muted-foreground`}>
              <span className="block truncate">{formatDate(client.createdAt)}</span>
            </TableCell>
            {restore && (
              <TableCell className={COLUMNS.actions}>
                <RestoreButton client={client} restore={restore} />
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function ArchivedTableSkeleton({
  rows = 10,
  withActions = false,
}: {
  rows?: number;
  withActions?: boolean;
}) {
  return (
    <Table className="table-fixed">
      <Head withActions={withActions} />
      <TableBody>
        {Array.from({ length: rows }, (_, index) => (
          <TableRow key={index}>
            <TableCell>
              <Skeleton className="h-4 w-3/4" />
            </TableCell>
            <TableCell className={COLUMNS.status}>
              <Skeleton className="h-5 w-16 rounded-full" />
            </TableCell>
            <TableCell className={COLUMNS.archived}>
              <Skeleton className="h-4 w-16" />
            </TableCell>
            <TableCell className={COLUMNS.added}>
              <Skeleton className="h-4 w-16" />
            </TableCell>
            {withActions && (
              <TableCell className={COLUMNS.actions}>
                <Skeleton className="ml-auto h-7 w-16" />
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
