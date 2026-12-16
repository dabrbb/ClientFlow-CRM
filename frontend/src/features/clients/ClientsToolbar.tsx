import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  SEARCH_DEBOUNCE_MS,
  initialDraft,
  markCommitted,
  pendingValue,
  syncFromUrl,
  typeInto,
} from '@/features/clients/search-draft';
import {
  PAGE_SIZES,
  type ClientsPageParams,
  type PageSize,
} from '@/features/clients/clients-query';
import { clientStatusValues } from '@/api/schema';
import type { ClientStatus } from '@/lib/api/endpoints/clients';
import { CLIENT_STATUS_LABELS } from '@/lib/labels';

const ALL = 'ALL';

export interface ClientsToolbarProps {
  params: Pick<ClientsPageParams, 'search' | 'status' | 'limit'>;
  /** Anything to clear: a search, a status, or a page size other than the default. */
  canClear: boolean;
  onSearch: (value: string) => void;
  onStatus: (status: ClientStatus | undefined) => void;
  onLimit: (limit: PageSize) => void;
  onClear: () => void;
}

export function ClientsToolbar({
  params,
  canClear,
  onSearch,
  onStatus,
  onLimit,
  onClear,
}: ClientsToolbarProps) {
  const [box, setBox] = useState(() => initialDraft(params.search));

  // The URL changed (Back/Forward, Clear filters): adopt it. Done while rendering, the documented
  // way to derive state from props, so there is no frame with a stale input.
  const synced = syncFromUrl(box, params.search);
  if (synced !== box) setBox(synced);

  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  });

  const commit = (value: string) => {
    setBox((current) => markCommitted(current, value));
    latest.current(value);
  };

  // One request per pause, not per letter. Typing again, a URL change or leaving cancels the timer.
  const pending = pendingValue(synced);
  useEffect(() => {
    if (pending === null) return;
    const timer = setTimeout(() => commit(pending), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-52 flex-1 sm:max-w-sm">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label="Search clients"
          placeholder="Search name, email or phone"
          className="pl-8"
          value={synced.draft}
          onChange={(event) => setBox(typeInto(synced, event.target.value))}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            const value = pendingValue(synced);
            if (value !== null) commit(value);
          }}
        />
      </div>

      <Select
        value={params.status ?? ALL}
        onValueChange={(value) => onStatus(value === ALL ? undefined : (value as ClientStatus))}
      >
        <SelectTrigger aria-label="Filter by status" className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All statuses</SelectItem>
          {clientStatusValues.map((status) => (
            <SelectItem key={status} value={status}>
              {CLIENT_STATUS_LABELS[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={String(params.limit)}
        onValueChange={(value) => onLimit(Number(value) as PageSize)}
      >
        <SelectTrigger aria-label="Rows per page" className="w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAGE_SIZES.map((size) => (
            <SelectItem key={size} value={String(size)}>
              {size} / page
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button variant="ghost" size="sm" disabled={!canClear} onClick={onClear}>
        Clear filters
      </Button>
    </div>
  );
}
