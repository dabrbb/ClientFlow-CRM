import { SearchBox } from '@/components/SearchBox';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { dealStageValues } from '@/api/schema';
import { PAGE_SIZES, type PageSize } from '@/features/clients/clients-query';
import {
  SORT_CHOICES,
  sortChoiceKey,
  type ClientOption,
  type DealsPageParams,
  type SortChoice,
} from '@/features/deals/deals-query';
import type { DealStage } from '@/lib/api/endpoints/deals';
import { STAGE_LABELS } from '@/lib/labels';

const ALL = 'ALL';

export interface DealsToolbarProps {
  params: Pick<DealsPageParams, 'search' | 'stage' | 'client' | 'sort' | 'order' | 'limit'>;
  /** The clients that have deals (see clientOptions). */
  clients: readonly ClientOption[];
  /** Anything to clear: a search, a filter, or a page size other than the default. */
  canClear: boolean;
  onSearch: (value: string) => void;
  onStage: (stage: DealStage | undefined) => void;
  onClient: (client: number | undefined) => void;
  onSort: (choice: Pick<SortChoice, 'sort' | 'order'>) => void;
  onLimit: (limit: PageSize) => void;
  onClear: () => void;
}

export function DealsToolbar({
  params,
  clients,
  canClear,
  onSearch,
  onStage,
  onClient,
  onSort,
  onLimit,
  onClear,
}: DealsToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox
        value={params.search}
        label="Search deals"
        placeholder="Search deal title"
        onSearch={onSearch}
      />

      <Select
        value={params.stage ?? ALL}
        onValueChange={(value) => onStage(value === ALL ? undefined : (value as DealStage))}
      >
        <SelectTrigger aria-label="Filter by stage" className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All stages</SelectItem>
          {dealStageValues.map((stage) => (
            <SelectItem key={stage} value={stage}>
              {STAGE_LABELS[stage]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={params.client === undefined ? ALL : String(params.client)}
        onValueChange={(value) => onClient(value === ALL ? undefined : Number(value))}
      >
        <SelectTrigger aria-label="Filter by client" className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All clients</SelectItem>
          {clients.map((client) => (
            <SelectItem key={client.id} value={String(client.id)}>
              {client.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={sortChoiceKey(params)}
        onValueChange={(value) => {
          const choice = SORT_CHOICES.find((candidate) => sortChoiceKey(candidate) === value);
          if (choice) onSort(choice);
        }}
      >
        <SelectTrigger aria-label="Sort deals" className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SORT_CHOICES.map((choice) => (
            <SelectItem key={sortChoiceKey(choice)} value={sortChoiceKey(choice)}>
              {choice.label}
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
