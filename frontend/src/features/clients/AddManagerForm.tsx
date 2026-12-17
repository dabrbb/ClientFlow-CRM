import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ActionNotice } from '@/features/clients/ActionNotice';
import {
  SEARCH_THRESHOLD,
  candidates,
  filterByName,
  validSelection,
} from '@/features/clients/add-manager';
import type { ClientManager } from '@/lib/api/endpoints/clients';
import type { Colleague } from '@/lib/api/endpoints/users';
import { getErrorMessage } from '@/lib/api/errors';
import { ROLE_LABELS } from '@/lib/labels';
import type { ApiResource } from '@/lib/use-api-resource';

export const SEARCH_ID = 'add-manager-search';
const GROUP_NAME = 'add-manager-user';

// The picker of "Add manager", without state: the list of users loaded, who is assigned already,
// what is typed and chosen, and whether a request is running all come in as props, so every state
// renders on its own.
export function AddManagerForm({
  users,
  assigned,
  query,
  selected,
  pending,
  notice,
  noticeKey,
  onQuery,
  onSelect,
  onSubmit,
  onCancel,
  onDismissNotice,
}: {
  users: Pick<ApiResource<Colleague[]>, 'status' | 'data' | 'error' | 'reload'>;
  assigned: readonly ClientManager[];
  query: string;
  selected: number | null;
  pending: boolean;
  /** What the API refused (409, 404, ...); null for none. */
  notice: string | null;
  noticeKey: number;
  onQuery: (query: string) => void;
  onSelect: (id: number) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onDismissNotice: () => void;
}) {
  const pickable = users.data === null ? [] : candidates(users.data, assigned);
  const shown = filterByName(pickable, query);
  const chosen = validSelection(selected, pickable);

  let body;
  if (users.data === null && users.status === 'error') {
    body = (
      <div className="grid gap-3" role="alert">
        <p className="text-sm text-destructive">{getErrorMessage(users.error)}</p>
        <div>
          <Button type="button" variant="outline" size="sm" onClick={users.reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else if (users.data === null) {
    body = (
      <div role="status" aria-label="Loading users" className="grid gap-3">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-3/5" />
      </div>
    );
  } else if (pickable.length === 0) {
    body = (
      <p className="text-sm text-muted-foreground">
        {users.data.length === 0
          ? 'There are no users to add.'
          : 'Everyone is already assigned to this client.'}
      </p>
    );
  } else {
    body = (
      <div className="grid gap-3">
        {pickable.length > SEARCH_THRESHOLD && (
          <Input
            id={SEARCH_ID}
            type="search"
            value={query}
            disabled={pending}
            placeholder="Search by name"
            aria-label="Search users by name"
            autoComplete="off"
            onChange={(event) => onQuery(event.target.value)}
          />
        )}
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">No users match your search.</p>
        ) : (
          <fieldset disabled={pending} className="min-w-0">
            <legend className="sr-only">Choose a user to add</legend>
            <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
              {shown.map((user) => (
                <li key={user.id}>
                  <label className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring">
                    <input
                      type="radio"
                      name={GROUP_NAME}
                      value={user.id}
                      checked={chosen === user.id}
                      onChange={() => onSelect(user.id)}
                    />
                    <span className="min-w-0 font-medium break-words">{user.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {ROLE_LABELS[user.role] ?? user.role}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
      </div>
    );
  }

  return (
    <form
      noValidate
      aria-busy={pending}
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {notice && (
        <ActionNotice key={noticeKey} tone="error" message={notice} onDismiss={onDismissNotice} />
      )}
      {body}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || chosen === null} aria-busy={pending}>
          {pending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              Adding…
            </>
          ) : (
            'Add manager'
          )}
        </Button>
      </div>
    </form>
  );
}
