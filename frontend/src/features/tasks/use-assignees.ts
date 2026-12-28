import { clientsApi } from '@/lib/api/endpoints/clients';
import { dealsApi } from '@/lib/api/endpoints/deals';
import { usersApi } from '@/lib/api/endpoints/users';
import type { ApiError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiResource } from '@/lib/use-api-resource';
import type { Person } from '@/features/tasks/task-form';

export interface Assignees {
  /** The people the API would accept; null while they are not known. */
  options: Person[] | null;
  error: ApiError | null;
  reload: () => void;
}

// Who a task may be given to, by the API's own rules: with a deal, the managers of the deal's
// client who are not disabled; without one (null), a manager only themselves and an admin anyone. A task names only its
// deal, so its client is looked up first.
export function useAssignees(of: { clientId: number } | { dealId: number } | null): Assignees {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const key = of ? JSON.stringify(of) : isAdmin ? 'everyone' : 'self';

  const resource = useApiResource<Person[]>(async (signal) => {
    if (of) {
      const clientId =
        'clientId' in of ? of.clientId : (await dealsApi.get(of.dealId, signal)).client.id;
      const managers = await clientsApi.managers(clientId, signal);
      return managers.filter((manager) => !manager.disabled);
    }
    if (isAdmin) return usersApi.colleagues(signal);
    return user ? [{ id: user.id, name: user.name }] : [];
  }, key);

  // While another list loads the hook still holds the previous one, which is about other people.
  return {
    options: resource.status === 'success' ? resource.data : null,
    error: resource.error,
    reload: resource.reload,
  };
}
