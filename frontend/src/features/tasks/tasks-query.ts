import { taskStatusValues } from '@/api/schema';
import {
  limitFromUrl,
  oneOf,
  pageFromUrl,
  toText,
  type PageSize,
} from '@/features/clients/clients-query';
import { compareValues } from '@/features/deals/deals-query';
import { deadline, isOpenTask } from '@/features/tasks/task-rules';
import type { Task, TaskStatus } from '@/lib/api/endpoints/tasks';

export type TaskScope = 'mine' | 'all';
/** One status, or a group: OPEN is "to do" and "in progress" together. */
export type TaskStatusFilter = 'OPEN' | 'ALL' | TaskStatus;
export type TaskSort = 'dueDate' | 'title' | 'createdAt';
export type TaskOrder = 'asc' | 'desc';

export const STATUS_FILTERS: readonly TaskStatusFilter[] = ['OPEN', 'ALL', ...taskStatusValues];
export const TASK_SORTS: readonly TaskSort[] = ['dueDate', 'title', 'createdAt'];

// The state of the Tasks page, as it lives in the URL. Only `scope` is a question to the API; the
// rest is applied in the browser, because the API returns every task in one answer.
export interface TasksPageParams {
  scope: TaskScope;
  page: number;
  limit: PageSize;
  search: string;
  status: TaskStatusFilter;
  sort: TaskSort;
  order: TaskOrder;
}

// What is left to do, the most urgent first.
export const TASKS_PAGE_DEFAULTS: TasksPageParams = {
  scope: 'mine',
  page: 1,
  limit: 10,
  search: '',
  status: 'OPEN',
  sort: 'dueDate',
  order: 'asc',
};

// Turns whatever the URL holds into a complete, valid page state. It always returns every key (the
// router merges the raw search with this result, so a missing key would let a raw value through).
export function validateTasksSearch(search: Record<string, unknown>): TasksPageParams {
  return {
    scope: oneOf(search.scope, ['mine', 'all'] as const) ?? TASKS_PAGE_DEFAULTS.scope,
    page: pageFromUrl(search.page),
    limit: limitFromUrl(search.limit),
    search: toText(search.search),
    status: oneOf(search.status, STATUS_FILTERS) ?? TASKS_PAGE_DEFAULTS.status,
    sort: oneOf(search.sort, TASK_SORTS) ?? TASKS_PAGE_DEFAULTS.sort,
    order: oneOf(search.order, ['asc', 'desc'] as const) ?? TASKS_PAGE_DEFAULTS.order,
  };
}

// Changing what is listed, or how, starts from page 1.
export const withChange = (
  prev: TasksPageParams,
  change: Partial<Omit<TasksPageParams, 'page'>>,
): TasksPageParams => ({ ...prev, ...change, page: 1 });

// The scope and the sort are not filters, so they stay.
export const cleared = (prev: TasksPageParams): TasksPageParams =>
  withChange(prev, {
    search: TASKS_PAGE_DEFAULTS.search,
    status: TASKS_PAGE_DEFAULTS.status,
    limit: TASKS_PAGE_DEFAULTS.limit,
  });

export const hasFilters = (params: Pick<TasksPageParams, 'search' | 'status'>): boolean =>
  params.search.trim() !== '' || params.status !== TASKS_PAGE_DEFAULTS.status;

export const canClearFilters = (
  params: Pick<TasksPageParams, 'search' | 'status' | 'limit'>,
): boolean => hasFilters(params) || params.limit !== TASKS_PAGE_DEFAULTS.limit;

// A click on a column header: the active column flips, another one starts in its natural direction
// (the soonest due, A to Z, the newest).
export function sortToggle(
  current: Pick<TasksPageParams, 'sort' | 'order'>,
  column: TaskSort,
): Pick<TasksPageParams, 'sort' | 'order'> {
  if (column === current.sort) {
    return { sort: column, order: current.order === 'asc' ? 'desc' : 'asc' };
  }
  return { sort: column, order: column === 'createdAt' ? 'desc' : 'asc' };
}

export interface TaskSortChoice {
  sort: TaskSort;
  order: TaskOrder;
  label: string;
}

// The same sorts as the column headers, for a narrow screen where some columns are hidden.
export const SORT_CHOICES: readonly TaskSortChoice[] = [
  { sort: 'dueDate', order: 'asc', label: 'Due soonest' },
  { sort: 'dueDate', order: 'desc', label: 'Due latest' },
  { sort: 'title', order: 'asc', label: 'Title A–Z' },
  { sort: 'title', order: 'desc', label: 'Title Z–A' },
  { sort: 'createdAt', order: 'desc', label: 'Newest first' },
  { sort: 'createdAt', order: 'asc', label: 'Oldest first' },
];

export function filterTasks<T extends Pick<Task, 'title' | 'status'>>(
  tasks: readonly T[],
  { search, status }: Pick<TasksPageParams, 'search' | 'status'>,
): T[] {
  const needle = search.trim().toLocaleLowerCase();
  return tasks.filter(
    (task) =>
      (status === 'ALL' || (status === 'OPEN' ? isOpenTask(task) : task.status === status)) &&
      (needle === '' || task.title.toLocaleLowerCase().includes(needle)),
  );
}

const sortKey = (task: Task, sort: TaskSort) => (sort === 'dueDate' ? deadline(task) : task[sort]);

// Due dates compare by the deadline: a task due "today" has until the end of the day, so one that
// was due this morning, already overdue, comes before it. No due date goes last in either direction;
// the newest id wins a tie, so the order is stable.
export function sortTasks(
  tasks: readonly Task[],
  { sort, order }: Pick<TasksPageParams, 'sort' | 'order'>,
): Task[] {
  return [...tasks].sort(
    (a, b) =>
      compareValues(sortKey(a, sort), sortKey(b, sort), order, sort === 'title') || b.id - a.id,
  );
}

export interface TasksView {
  /** The rows of the requested page (empty when that page does not exist). */
  rows: Task[];
  /** Tasks after the search and the status filter, before paging. */
  total: number;
  /** Tasks before any filter. */
  all: number;
  pages: number;
}

export function buildView(tasks: readonly Task[], params: TasksPageParams): TasksView {
  const matching = sortTasks(filterTasks(tasks, params), params);
  const offset = (params.page - 1) * params.limit;
  return {
    rows: matching.slice(offset, offset + params.limit),
    total: matching.length,
    all: tasks.length,
    pages: Math.ceil(matching.length / params.limit),
  };
}
