import { SearchBox } from '@/components/SearchBox';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox
        value={params.search}
        label="Search clients"
        placeholder="Search name, email or phone"
        onSearch={onSearch}
      />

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
