import type { ReactNode } from 'react';
import { SearchBox } from '@/components/SearchBox';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { incompleteNote, type PickedClient } from '@/features/deals/deal-client-picker';
import type { ClientsPage } from '@/lib/api/endpoints/clients';
import { getErrorMessage } from '@/lib/api/errors';
import type { ApiResource } from '@/lib/use-api-resource';
import { cn } from '@/lib/utils';

const GROUP_NAME = 'create-deal-client';

// The client chooser of the new-deal form, without state: the loaded page of clients, the search
// that was sent, the chosen client and whether a request is running all come in as props, so every
// state renders on its own. The chosen client is kept apart from the list (a new search replaces
// the list, not the choice).
export function DealClientPicker({
  id,
  clients,
  search,
  selected,
  pending,
  error,
  isAdmin,
  poolLink,
  onSearch,
  onSelect,
}: {
  /** The id of the wrapper, so the form can move focus here after a refused submit. */
  id: string;
  clients: Pick<ApiResource<ClientsPage>, 'status' | 'data' | 'error' | 'reload'>;
  /** The search the list was loaded for. */
  search: string;
  selected: PickedClient | null;
  pending: boolean;
  /** What is wrong with the choice (shown only when the form decides to), or undefined. */
  error?: string;
  isAdmin: boolean;
  /** The link to the client pool, shown to a manager who has no clients. */
  poolLink: ReactNode;
  onSearch: (search: string) => void;
  onSelect: (client: PickedClient) => void;
}) {
  const page = clients.data;
  const searching = search.trim() !== '';
  const refreshing = clients.status === 'loading' && page !== null;
  const note = page ? incompleteNote(page.meta, page.data.length, search) : null;
  // A person with no clients at all (not just no match) cannot make a deal.
  const noClientsAtAll = page !== null && page.meta.total === 0 && !searching;

  let list: ReactNode;
  if (page === null && clients.status === 'error') {
    list = (
      <div className="grid gap-3" role="alert">
        <p className="text-sm text-destructive">{getErrorMessage(clients.error)}</p>
        <div>
          <Button type="button" variant="outline" size="sm" onClick={clients.reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else if (page === null) {
    list = (
      <div role="status" aria-label="Loading clients" className="grid gap-3">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-3/5" />
      </div>
    );
  } else if (noClientsAtAll) {
    list = (
      <p className="text-sm text-muted-foreground" role="status">
        {isAdmin ? (
          'There are no clients yet. Create one first.'
        ) : (
          <>You have no clients yet. Take one from the pool first: {poolLink}</>
        )}
      </p>
    );
  } else if (page.data.length === 0) {
    list = (
      <p className="text-sm text-muted-foreground" role="status">
        No clients match your search.
      </p>
    );
  } else {
    list = (
      <fieldset disabled={pending} className="min-w-0">
        <legend className="sr-only">Choose a client</legend>
        <ul
          className={cn(
            'max-h-48 divide-y overflow-y-auto rounded-lg border',
            refreshing && 'opacity-60',
          )}
        >
          {page.data.map((client) => (
            <li key={client.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring">
                <input
                  type="radio"
                  name={GROUP_NAME}
                  value={client.id}
                  checked={selected?.id === client.id}
                  onChange={() => onSelect({ id: client.id, name: client.name })}
                />
                <span className="min-w-0 font-medium break-words">{client.name}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    );
  }

  return (
    <div
      id={id}
      tabIndex={-1}
      aria-busy={refreshing}
      className="grid gap-2 outline-none"
      // Enter in the search box runs the search; it must not also submit the whole form.
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') {
          event.preventDefault();
        }
      }}
    >
      <p className="text-sm leading-none font-medium">Client</p>
      <p className="text-sm" aria-live="polite">
        {selected ? (
          <>
            <span className="text-muted-foreground">Chosen: </span>
            <span className="font-medium break-words">{selected.name}</span>
          </>
        ) : (
          <span className="text-muted-foreground">None chosen yet.</span>
        )}
      </p>
      {!noClientsAtAll && (
        <fieldset disabled={pending} className="min-w-0">
          <SearchBox
            value={search}
            label="Search clients by name"
            placeholder="Search by name"
            onSearch={onSearch}
          />
        </fieldset>
      )}
      {list}
      {note && (
        <p className="text-xs text-muted-foreground" role="status">
          {note}
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
