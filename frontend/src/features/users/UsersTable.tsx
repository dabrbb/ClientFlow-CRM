import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { SortableHead } from '@/components/table-parts';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { accessButtonId } from '@/features/users/user-access';
import type { UserSort, UsersPageParams } from '@/features/users/users-query';
import type { User } from '@/lib/api/endpoints/users';
import { formatDate } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

// The name and the link are always there; the email gets its column at lg, the role at sm, the date
// at xl. Until then the first two are lines under the name.
const COLUMNS = {
  name: '',
  email: 'hidden w-[34%] lg:table-cell',
  role: 'hidden w-28 sm:table-cell',
  created: 'hidden w-32 xl:table-cell',
  actions: 'w-24 sm:w-44',
} as const;

export function UsersTable({
  users,
  selfId,
  sorting,
  onSort,
  activityLink,
  access,
}: {
  users: readonly User[];
  selfId: number | null;
  sorting: Pick<UsersPageParams, 'sort' | 'order'>;
  onSort: (column: UserSort) => void;
  /** The link to what this person did. */
  activityLink: (user: User) => ReactNode;
  /** The Disable and Enable buttons. Nobody can disable themselves, so the own row has none. */
  access: { pending: boolean; onChange: (user: User) => void };
}) {
  const head = { sorting, onSort };
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <SortableHead column="name" label="Name" className={COLUMNS.name} {...head} />
          <TableHead className={COLUMNS.email}>Email</TableHead>
          <TableHead className={COLUMNS.role}>Role</TableHead>
          <SortableHead
            column="createdAt"
            label="Registered"
            className={COLUMNS.created}
            {...head}
          />
          <TableHead className={COLUMNS.actions}>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell className={cn(COLUMNS.name, 'whitespace-normal')}>
              <span className="font-medium [overflow-wrap:anywhere]">{user.name}</span>
              {user.id === selfId && <span className="text-xs text-muted-foreground"> (You)</span>}
              {user.disabledAt && (
                <span className="ml-2 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20 ring-inset">
                  Disabled
                </span>
              )}
              <span className="mt-0.5 block text-xs [overflow-wrap:anywhere] text-muted-foreground lg:hidden">
                {user.email}
              </span>
              <span className="block text-xs text-muted-foreground sm:hidden">
                {ROLE_LABELS[user.role] ?? user.role}
              </span>
            </TableCell>
            <TableCell className={COLUMNS.email}>
              <span className="block truncate" title={user.email}>
                {user.email}
              </span>
            </TableCell>
            <TableCell className={COLUMNS.role}>{ROLE_LABELS[user.role] ?? user.role}</TableCell>
            <TableCell className={cn(COLUMNS.created, 'text-muted-foreground')}>
              {formatDate(user.createdAt)}
            </TableCell>
            <TableCell className={COLUMNS.actions}>
              <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-4">
                {activityLink(user)}
                {user.id === selfId ? (
                  // Keeps the links of all rows in one line.
                  <span className="hidden w-18 sm:block" />
                ) : (
                  <Button
                    id={accessButtonId(user.id)}
                    variant="outline"
                    size="sm"
                    className="w-18"
                    disabled={access.pending}
                    aria-label={`${user.disabledAt ? 'Enable' : 'Disable'} ${user.name}`}
                    onClick={() => access.onChange(user)}
                  >
                    {user.disabledAt ? 'Enable' : 'Disable'}
                  </Button>
                )}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
