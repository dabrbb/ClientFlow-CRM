import { roleValues } from '@/api/schema';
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
  hasFilters,
  USERS_PAGE_DEFAULTS,
  type UserSort,
  type UsersPageParams,
} from '@/features/users/users-query';
import type { User } from '@/lib/api/endpoints/users';
import { ROLE_LABELS } from '@/lib/labels';

const ALL = 'ALL';

// The same sorts as the column headers: the date has no column on a narrow screen.
const SORTS: readonly { value: `${UserSort}:${'asc' | 'desc'}`; label: string }[] = [
  { value: 'name:asc', label: 'Name A–Z' },
  { value: 'name:desc', label: 'Name Z–A' },
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
];

export function UsersToolbar({
  params,
  onChange,
  onClear,
}: {
  params: UsersPageParams;
  onChange: (change: Partial<Omit<UsersPageParams, 'page'>>) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox
        value={params.search}
        label="Search users"
        placeholder="Search name or email"
        onSearch={(search) => onChange({ search: search.trim() })}
      />

      <Select
        value={params.role ?? ALL}
        onValueChange={(value) =>
          onChange({ role: value === ALL ? undefined : (value as User['role']) })
        }
      >
        <SelectTrigger aria-label="Filter by role" className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All roles</SelectItem>
          {roleValues.map((role) => (
            <SelectItem key={role} value={role}>
              {ROLE_LABELS[role]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={`${params.sort}:${params.order}`}
        onValueChange={(value) => {
          const [sort, order] = value.split(':') as [UserSort, 'asc' | 'desc'];
          onChange({ sort, order });
        }}
      >
        <SelectTrigger aria-label="Sort users" className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SORTS.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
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

      <Button
        variant="ghost"
        size="sm"
        disabled={!hasFilters(params) && params.limit === USERS_PAGE_DEFAULTS.limit}
        onClick={onClear}
      >
        Clear filters
      </Button>
    </div>
  );
}
