import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Deal } from '@/lib/api/endpoints/deals';
import { getErrorMessage } from '@/lib/api/errors';
import type { ApiResource } from '@/lib/use-api-resource';

// More rows than this are not drawn; typing narrows the list.
export const DEAL_PICK_LIMIT = 50;

const ROW =
  'flex cursor-pointer items-center gap-3 px-3 py-2 text-sm has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring';

export function matchingDeals(deals: readonly Deal[], search: string): Deal[] {
  const needle = search.trim().toLocaleLowerCase();
  return deals.filter((deal) =>
    `${deal.title} ${deal.client.name}`.toLocaleLowerCase().includes(needle),
  );
}

// The optional deal of a new task. "No deal" is a choice like any other, so a choice can be undone.
// The deals are loaded once and searched here; if they cannot be loaded, a task without a deal can
// still be made.
export function TaskDealPicker({
  deals,
  selected,
  pending,
  onSelect,
}: {
  deals: Pick<ApiResource<Deal[]>, 'data' | 'error' | 'reload'>;
  selected: Deal | null;
  pending: boolean;
  onSelect: (deal: Deal | null) => void;
}) {
  const [search, setSearch] = useState('');
  const found = matchingDeals(deals.data ?? [], search);

  return (
    <fieldset disabled={pending} className="grid min-w-0 gap-2">
      <legend className="mb-2 text-sm leading-none font-medium">Deal</legend>
      <p className="text-sm [overflow-wrap:anywhere]" aria-live="polite">
        <span className="text-muted-foreground">Chosen: </span>
        {selected ? `${selected.title} (${selected.client.name})` : 'No deal'}
      </p>
      <Input
        type="search"
        aria-label="Search deals by title or client"
        placeholder="Search by title or client"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        // Enter here must not submit the whole form.
        onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      />
      <ul className="max-h-40 divide-y overflow-y-auto rounded-lg border">
        <li>
          <label className={ROW}>
            <input
              type="radio"
              name="task-deal"
              checked={selected === null}
              onChange={() => onSelect(null)}
            />
            No deal
          </label>
        </li>
        {found.slice(0, DEAL_PICK_LIMIT).map((deal) => (
          <li key={deal.id}>
            <label className={ROW}>
              <input
                type="radio"
                name="task-deal"
                checked={selected?.id === deal.id}
                onChange={() => onSelect(deal)}
              />
              <span className="grid min-w-0">
                <span className="font-medium [overflow-wrap:anywhere]">{deal.title}</span>
                <span className="text-xs [overflow-wrap:anywhere] text-muted-foreground">
                  {deal.client.name}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {deals.error ? (
        <div className="flex flex-wrap items-center gap-2" role="alert">
          <p className="text-sm text-destructive">{getErrorMessage(deals.error)}</p>
          <Button type="button" variant="outline" size="sm" onClick={deals.reload}>
            Try again
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground" role="status">
          {deals.data === null
            ? 'Loading deals…'
            : found.length === 0
              ? 'No deals match your search.'
              : found.length > DEAL_PICK_LIMIT
                ? `Showing the first ${DEAL_PICK_LIMIT} of ${found.length} deals. Type to narrow the list.`
                : 'Optional.'}
        </p>
      )}
    </fieldset>
  );
}
