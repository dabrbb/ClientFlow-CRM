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
import type { PoolClient } from '@/lib/api/endpoints/pool';
import { formatDate } from '@/lib/format';

// The pool card has no contacts (the API withholds them), so the columns are few. `table-fixed`
// plus truncation keeps long names in their cell. Below `sm` Status and Added leave their columns
// and appear as one compact line under the name, so the Claim button always fits.
const COLUMNS = {
  name: '',
  status: 'hidden w-28 sm:table-cell',
  added: 'hidden w-32 sm:table-cell',
  actions: 'w-[7.5rem] text-right',
} as const;

export interface PoolClaimControl {
  /** The client being claimed right now, or null. While one is, every Claim button is off. */
  pendingId: number | null;
  onClaim: (client: PoolClient) => void;
}

function Head() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className={COLUMNS.name}>Name</TableHead>
        <TableHead className={COLUMNS.status}>Status</TableHead>
        <TableHead className={COLUMNS.added}>Added</TableHead>
        <TableHead className={COLUMNS.actions}>Actions</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function ClaimButton({ client, claim }: { client: PoolClient; claim: PoolClaimControl }) {
  const claiming = claim.pendingId === client.id;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={claim.pendingId !== null}
      aria-busy={claiming}
      aria-label={`${claiming ? 'Claiming' : 'Claim'} ${client.name}`}
      onClick={() => claim.onClaim(client)}
    >
      {claiming ? (
        <>
          <Loader2 className="animate-spin" aria-hidden="true" />
          Claiming…
        </>
      ) : (
        'Claim'
      )}
    </Button>
  );
}

// Without `claim` the rows are plain text.
export function PoolTable({
  clients,
  claim,
}: {
  clients: readonly PoolClient[];
  claim?: PoolClaimControl;
}) {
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
              <span className="mt-1 flex items-center gap-2 text-xs font-normal text-muted-foreground sm:hidden">
                <StatusBadge status={client.status} />
                <span className="truncate">{formatDate(client.createdAt)}</span>
              </span>
            </TableCell>
            <TableCell className={COLUMNS.status}>
              <StatusBadge status={client.status} />
            </TableCell>
            <TableCell className={`${COLUMNS.added} text-muted-foreground`}>
              <span className="block truncate">{formatDate(client.createdAt)}</span>
            </TableCell>
            <TableCell className={COLUMNS.actions}>
              {claim && <ClaimButton client={client} claim={claim} />}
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
            <TableCell className={COLUMNS.actions}>
              <Skeleton className="ml-auto h-7 w-14" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
