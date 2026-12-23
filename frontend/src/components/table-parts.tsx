import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';

// A missing value is a dash, never the word "null". aria-label does nothing on a plain span, so the
// dash is hidden from screen readers and a visually hidden text says what it means.
export function EmptyValue() {
  return (
    <>
      <span aria-hidden className="text-muted-foreground">
        —
      </span>
      <span className="sr-only">Not provided</span>
    </>
  );
}

export interface ColumnSort<C extends string> {
  sort: C;
  order: 'asc' | 'desc';
}

// A sortable header: the whole label is a button; the th carries aria-sort. Shared by every table
// that sorts by clicking a column name (Clients, Deals).
export function SortableHead<C extends string>({
  column,
  label,
  className,
  sorting,
  onSort,
}: {
  column: C;
  label: string;
  className: string;
  sorting: ColumnSort<C>;
  onSort: (column: C) => void;
}) {
  const active = sorting.sort === column;
  const Icon = !active ? ArrowUpDown : sorting.order === 'asc' ? ArrowUp : ArrowDown;
  return (
    <TableHead
      className={className}
      aria-sort={!active ? 'none' : sorting.order === 'asc' ? 'ascending' : 'descending'}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className="-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {label}
        <Icon aria-hidden className={cn('size-3.5', !active && 'text-muted-foreground/60')} />
      </button>
    </TableHead>
  );
}
