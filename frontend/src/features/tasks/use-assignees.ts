import { clientsApi } from '@/lib/api/endpoints/clients';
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
// client; without one, a manager only themselves and an admin anyone.
export function useAssignees(clientId: number | null): Assignees {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const key = clientId !== null ? `client:${clientId}` : isAdmin ? 'everyone' : 'self';

  const resource = useApiResource<Person[]>(async (signal) => {
    if (clientId !== null) return clientsApi.managers(clientId, signal);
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
