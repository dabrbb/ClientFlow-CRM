import { SearchBox } from '@/components/SearchBox';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PAGE_SIZES, type PageSize } from '@/features/clients/clients-query';
import {
  canClearFilters,
  SORT_CHOICES,
  STATUS_FILTERS,
  type TasksPageParams,
  type TaskSortChoice,
  type TaskStatusFilter,
} from '@/features/tasks/tasks-query';
import { TASK_STATUS_LABELS } from '@/lib/labels';

const FILTER_LABELS: Record<TaskStatusFilter, string> = {
  OPEN: 'Open tasks',
  ALL: 'All statuses',
  ...TASK_STATUS_LABELS,
};

const sortChoiceKey = (choice: Pick<TaskSortChoice, 'sort' | 'order'>): string =>
  `${choice.sort}:${choice.order}`;

export function TasksToolbar({
  params,
  onChange,
  onClear,
}: {
  params: TasksPageParams;
  onChange: (change: Partial<Omit<TasksPageParams, 'page'>>) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox
        value={params.search}
        label="Search tasks"
        placeholder="Search task title"
        onSearch={(search) => onChange({ search: search.trim() })}
      />

      <Select
        value={params.status}
        onValueChange={(value) => onChange({ status: value as TaskStatusFilter })}
      >
        <SelectTrigger aria-label="Filter by status" className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_FILTERS.map((status) => (
            <SelectItem key={status} value={status}>
              {FILTER_LABELS[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={sortChoiceKey(params)}
        onValueChange={(value) => {
          const choice = SORT_CHOICES.find((candidate) => sortChoiceKey(candidate) === value);
          if (choice) onChange({ sort: choice.sort, order: choice.order });
        }}
      >
        <SelectTrigger aria-label="Sort tasks" className="w-40">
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
        onValueChange={(value) => onChange({ limit: Number(value) as PageSize })}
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

      <Button variant="ghost" size="sm" disabled={!canClearFilters(params)} onClick={onClear}>
        Clear filters
      </Button>
    </div>
  );
}
