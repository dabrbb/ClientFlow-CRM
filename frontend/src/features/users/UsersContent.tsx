import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ClientsPagination } from '@/features/clients/ClientsPagination';
import { ListCard } from '@/features/clients/ListCard';
import { buildView, type UserSort, type UsersPageParams } from '@/features/users/users-query';
import { UsersTable } from '@/features/users/UsersTable';
import type { User } from '@/lib/api/endpoints/users';
import type { ApiResource } from '@/lib/use-api-resource';

function UsersSkeleton() {
  return (
    <div className="grid gap-5 p-4">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-4 w-1/2" />
      ))}
    </div>
  );
}

// The body of the Users page for one load, without state. The list is never empty before the
// filters: the admin who reads it is in it.
export function UsersContent({
  resource,
  params,
  selfId,
  onSort,
  onPage,
  onClear,
  activityLink,
  access,
}: {
  resource: Pick<ApiResource<User[]>, 'status' | 'data' | 'error' | 'reload'>;
  params: UsersPageParams;
  selfId: number | null;
  onSort: (column: UserSort) => void;
  onPage: (page: number) => void;
  onClear: () => void;
  activityLink: (user: User) => ReactNode;
  access: { pending: boolean; onChange: (user: User) => void };
}) {
  return (
    <ListCard resource={resource} loadingLabel="Loading users" skeleton={<UsersSkeleton />}>
      {(users) => {
        const { rows, total, pages } = buildView(users, params);
        if (rows.length > 0) {
          return (
            <>
              <UsersTable
                users={rows}
                selfId={selfId}
                sorting={params}
                onSort={onSort}
                activityLink={activityLink}
                access={access}
              />
              <ClientsPagination
                meta={{ page: params.page, limit: params.limit, total, pages }}
                page={params.page}
                onPage={onPage}
              />
            </>
          );
        }
        return (
          <div className="grid gap-3 p-6">
            <p className="text-sm text-muted-foreground">
              {total > 0 ? 'This page does not exist.' : 'No users match your search or filter.'}
            </p>
            <div>
              <Button
                variant="outline"
                size="sm"
                onClick={total > 0 ? () => onPage(pages) : onClear}
              >
                {total > 0 ? 'Go to the last page' : 'Clear filters'}
              </Button>
            </div>
          </div>
        );
      }}
    </ListCard>
  );
}
