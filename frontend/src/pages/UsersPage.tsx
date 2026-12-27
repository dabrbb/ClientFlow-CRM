import { getRouteApi, Link } from '@tanstack/react-router';
import {
  sortToggle,
  USERS_PAGE_DEFAULTS,
  type UsersPageParams,
} from '@/features/users/users-query';
import { UsersContent } from '@/features/users/UsersContent';
import { UsersToolbar } from '@/features/users/UsersToolbar';
import { usersApi } from '@/lib/api/endpoints/users';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/users');

// ADMIN only: the route wraps it in RequireRole, so a manager never mounts this page and never
// sends the request. Read-only: the API has no way to create, change or disable a user.
export function UsersPage() {
  const { user } = useAuth();
  const params = route.useSearch();
  const navigate = route.useNavigate();
  const resource = useApiResource((signal) => usersApi.list(signal));

  // Each change is a history entry: Back undoes it.
  const change = (next: Partial<Omit<UsersPageParams, 'page'>>) =>
    void navigate({ search: (prev) => ({ ...prev, ...next, page: 1 }) });
  const { search, role, limit } = USERS_PAGE_DEFAULTS;
  const onClear = () => change({ search, role, limit });

  return (
    <div className="grid gap-4">
      <div>
        <h2 className="text-lg font-semibold">Users</h2>
        <p className="text-sm text-muted-foreground">Everyone who can sign in.</p>
      </div>
      <UsersToolbar params={params} onChange={change} onClear={onClear} />
      <UsersContent
        resource={resource}
        params={params}
        selfId={user?.id ?? null}
        onSort={(column) => change(sortToggle(params, column))}
        onPage={(page) => void navigate({ search: (prev) => ({ ...prev, page }) })}
        onClear={onClear}
        activityLink={({ id, name }) => (
          <Link
            to="/activity"
            search={{ user: id }}
            aria-label={`Activity of ${name}`}
            className="rounded-sm text-sm font-medium underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Activity
          </Link>
        )}
      />
    </div>
  );
}
