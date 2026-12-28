import { getRouteApi, Link } from '@tanstack/react-router';
import {
  ACTIVITY_PAGE_DEFAULTS,
  toActivityQuery,
  type ActivityPageParams,
} from '@/features/activity/activity-query';
import { ActivityContent } from '@/features/activity/ActivityContent';
import { ActivityToolbar } from '@/features/activity/ActivityToolbar';
import { activityApi } from '@/lib/api/endpoints/activity';
import { usersApi } from '@/lib/api/endpoints/users';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/activity');

const LINK =
  'rounded-sm font-medium underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

// ADMIN only: the route wraps it in RequireRole, so a manager never mounts this page and never
// sends its requests.
export function ActivityPage() {
  const params = route.useSearch();
  const navigate = route.useNavigate();

  const query = toActivityQuery(params);
  const resource = useApiResource(
    (signal) => activityApi.list(query, signal),
    JSON.stringify(query),
  );
  // The log holds only ids of the people it is about. Without their names it still works. The full
  // list, not the colleagues: that one leaves out disabled users.
  const people = useApiResource((signal) => usersApi.list(signal)).data;
  const nameOf = (id: number) => people?.find((person) => person.id === id)?.name ?? `user #${id}`;

  // Each change is a history entry: Back undoes it. What is listed starts again from page 1.
  const change = (next: Partial<Omit<ActivityPageParams, 'page'>>) =>
    void navigate({ search: (prev) => ({ ...prev, ...next, page: 1 }) });
  const onClear = () => void navigate({ search: ACTIVITY_PAGE_DEFAULTS });

  return (
    <div className="grid gap-4">
      <div>
        <h2 className="text-lg font-semibold">Activity</h2>
        <p className="text-sm text-muted-foreground">
          Who changed what, newest first. The From and To days are UTC days.
        </p>
      </div>
      <ActivityToolbar params={params} people={people} onChange={change} onClear={onClear} />
      <ActivityContent
        resource={resource}
        params={params}
        nameOf={nameOf}
        onPage={(page) => void navigate({ search: (prev) => ({ ...prev, page }) })}
        onClear={onClear}
        recordLink={({ entity, entityId }, children) => {
          // Only clients and deals have a page of their own.
          if (entity === 'Client') {
            return (
              <Link
                to="/clients/$clientId"
                params={{ clientId: String(entityId) }}
                className={LINK}
              >
                {children}
              </Link>
            );
          }
          if (entity === 'Deal') {
            return (
              <Link to="/deals/$dealId" params={{ dealId: String(entityId) }} className={LINK}>
                {children}
              </Link>
            );
          }
          return children;
        }}
      />
    </div>
  );
}
