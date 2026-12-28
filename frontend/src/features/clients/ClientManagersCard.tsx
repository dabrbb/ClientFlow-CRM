import type { ReactNode } from 'react';
import { UserMinus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { ClientManager } from '@/lib/api/endpoints/clients';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { removeButtonId } from '@/features/clients/remove-manager';
import { formatDate } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/labels';
import type { ApiResource } from '@/lib/use-api-resource';

export const POOL_TEXT = 'Unassigned — in the pool';
// A manager can only open a client assigned to them, so for them an empty list is not expected;
// the text stays neutral and says nothing about the pool.
export const NO_MANAGERS_TEXT = 'No managers are assigned to this client.';

function Heading({ action }: { action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h3 className="text-base font-medium">Assigned managers</h3>
      {action}
    </div>
  );
}

export interface ManagerRemoval {
  /** The signed-in user: their row gets a "You" mark. */
  selfId: number | null;
  /** True while a request runs: every Remove button waits. */
  disabled: boolean;
  onRemove: (manager: ClientManager) => void;
}

function ManagerRow({ manager, removal }: { manager: ClientManager; removal?: ManagerRemoval }) {
  const self = removal?.selfId === manager.id;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="min-w-0 text-sm font-medium break-words">{manager.name}</span>
        {self && <span className="text-xs font-medium text-muted-foreground">(You)</span>}
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-600 ring-1 ring-slate-500/20 ring-inset">
          {ROLE_LABELS[manager.role] ?? manager.role}
        </span>
        {manager.disabled && (
          <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20 ring-inset">
            Disabled
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-sm text-muted-foreground">
          Assigned {formatDate(manager.assignedAt)}
        </span>
        {removal && (
          <Button
            id={removeButtonId(manager.id)}
            variant="outline"
            size="sm"
            disabled={removal.disabled}
            aria-label={`Remove ${manager.name}${self ? ' (you)' : ''}`}
            onClick={() => removal.onRemove(manager)}
          >
            <UserMinus aria-hidden="true" />
            Remove
          </Button>
        )}
      </div>
    </li>
  );
}

// The "Assigned managers" section for one load. Its own request, its own states: a failure here
// never touches the client card above it. It takes the resource as a prop and holds no hooks.
export function ClientManagersCard({
  resource,
  isAdmin,
  action,
  notice,
  removal,
}: {
  resource: Pick<ApiResource<ClientManager[]>, 'status' | 'data' | 'error' | 'reload'>;
  isAdmin: boolean;
  /** Next to the heading (the Add manager button). */
  action?: ReactNode;
  /** Between the heading and the list (the answer to the last action). */
  notice?: ReactNode;
  /** Remove buttons on the rows; left out, the list is read-only. */
  removal?: ManagerRemoval;
}) {
  const { status, data, error, reload } = resource;

  let body;
  if (data !== null) {
    body =
      data.length > 0 ? (
        <ul className="divide-y" aria-label="Assigned managers">
          {data.map((manager) => (
            <ManagerRow key={manager.id} manager={manager} removal={removal} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{isAdmin ? POOL_TEXT : NO_MANAGERS_TEXT}</p>
      );
  } else if (status === 'error') {
    body =
      isApiError(error) && error.kind === 'not_found' ? (
        <p className="text-sm text-muted-foreground" role="alert">
          The managers of this client are no longer available to you.
        </p>
      ) : (
        <div className="grid gap-3" role="alert">
          <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
          <div>
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          </div>
        </div>
      );
  } else {
    body = (
      <div role="status" aria-label="Loading managers" className="grid gap-3">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/5" />
      </div>
    );
  }

  return (
    <Card aria-busy={status === 'loading'}>
      <CardContent className="grid gap-4">
        <Heading action={action} />
        {notice}
        {body}
      </CardContent>
    </Card>
  );
}
