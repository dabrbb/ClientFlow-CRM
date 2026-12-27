import type { ReactNode } from 'react';
import { SortableHead } from '@/components/table-parts';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { UserSort, UsersPageParams } from '@/features/users/users-query';
import type { User } from '@/lib/api/endpoints/users';
import { formatDate } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

// The name and the link are always there; the email gets its column at md, the role at sm, the date
// at lg. Until then the first two are lines under the name.
const COLUMNS = {
  name: '',
  email: 'hidden w-[34%] md:table-cell',
  role: 'hidden w-28 sm:table-cell',
  created: 'hidden w-32 lg:table-cell',
  activity: 'w-20',
} as const;

export function UsersTable({
  users,
  selfId,
  sorting,
  onSort,
  activityLink,
}: {
  users: readonly User[];
  selfId: number | null;
  sorting: Pick<UsersPageParams, 'sort' | 'order'>;
  onSort: (column: UserSort) => void;
  /** The link to what this person did. */
  activityLink: (user: User) => ReactNode;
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
          <TableHead className={COLUMNS.activity}>
            <span className="sr-only">Activity</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell className={cn(COLUMNS.name, 'whitespace-normal')}>
              <span className="font-medium [overflow-wrap:anywhere]">{user.name}</span>
              {user.id === selfId && <span className="text-xs text-muted-foreground"> (You)</span>}
              <span className="mt-0.5 block text-xs [overflow-wrap:anywhere] text-muted-foreground md:hidden">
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
            <TableCell className={COLUMNS.activity}>{activityLink(user)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
