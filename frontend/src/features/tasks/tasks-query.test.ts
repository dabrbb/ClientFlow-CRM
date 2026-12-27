import { describe, expect, it } from 'vitest';
import {
  buildView,
  canClearFilters,
  cleared,
  filterTasks,
  hasFilters,
  sortTasks,
  sortToggle,
  TASKS_PAGE_DEFAULTS,
  validateTasksSearch,
  withChange,
  type TasksPageParams,
} from '@/features/tasks/tasks-query';
import { task } from '@/test/fixtures';

const params = (over: Partial<TasksPageParams> = {}) => ({ ...TASKS_PAGE_DEFAULTS, ...over });
const ids = (tasks: readonly { id: number }[]) => tasks.map((t) => t.id);

describe('validateTasksSearch', () => {
  it('an empty URL is my open tasks, the soonest due first, with every key present', () => {
    expect(validateTasksSearch({})).toEqual({
      scope: 'mine',
      page: 1,
      limit: 10,
      search: '',
      status: 'OPEN',
      sort: 'dueDate',
      order: 'asc',
    });
  });

  it('keeps valid values and repairs junk', () => {
    const good = {
      scope: 'all',
      page: 3,
      limit: 25,
      search: 'call',
      status: 'DONE',
      sort: 'title',
      order: 'desc',
    };
    expect(validateTasksSearch(good)).toEqual(good);
    expect(
      validateTasksSearch({
        scope: 'team',
        page: '-1',
        limit: 7,
        status: 'open',
        sort: 'id',
        order: 'up',
      }),
    ).toEqual(TASKS_PAGE_DEFAULTS);
  });
});

describe('changing the page state', () => {
  it('any change goes back to page 1 and keeps the rest', () => {
    expect(withChange(params({ page: 4, search: 'x' }), { scope: 'all' })).toEqual(
      params({ scope: 'all', search: 'x' }),
    );
  });

  it('Clear keeps the scope and the sort', () => {
    const state = params({
      scope: 'all',
      page: 2,
      limit: 50,
      search: 'x',
      status: 'ALL',
      sort: 'title',
    });
    expect(cleared(state)).toEqual(params({ scope: 'all', sort: 'title' }));
  });

  it('knows what counts as a filter', () => {
    expect(hasFilters(params())).toBe(false);
    expect(hasFilters(params({ status: 'ALL' }))).toBe(true);
    expect(hasFilters(params({ search: 'x' }))).toBe(true);
    expect(hasFilters(params({ limit: 25 }))).toBe(false);
    expect(canClearFilters(params({ limit: 25 }))).toBe(true);
    expect(canClearFilters(params({ scope: 'all', sort: 'title' }))).toBe(false);
  });

  it('a header click flips its column or starts another in its natural direction', () => {
    expect(sortToggle(params(), 'dueDate')).toEqual({ sort: 'dueDate', order: 'desc' });
    expect(sortToggle(params(), 'title')).toEqual({ sort: 'title', order: 'asc' });
    expect(sortToggle(params(), 'createdAt')).toEqual({ sort: 'createdAt', order: 'desc' });
  });
});

describe('filterTasks', () => {
  const tasks = [
    task({ id: 1, status: 'TODO', title: 'Call Anna' }),
    task({ id: 2, status: 'IN_PROGRESS', title: 'Email' }),
    task({ id: 3, status: 'DONE', title: 'call back' }),
    task({ id: 4, status: 'CANCELLED' }),
  ];
  it('OPEN is to do and in progress; ALL is everything; one status is itself', () => {
    expect(ids(filterTasks(tasks, params()))).toEqual([1, 2]);
    expect(ids(filterTasks(tasks, params({ status: 'ALL' })))).toEqual([1, 2, 3, 4]);
    expect(ids(filterTasks(tasks, params({ status: 'DONE' })))).toEqual([3]);
  });
  it('searches the title, ignoring case and spaces around', () => {
    expect(ids(filterTasks(tasks, params({ status: 'ALL', search: ' CALL ' })))).toEqual([1, 3]);
  });
});

describe('sortTasks', () => {
  const tasks = [
    task({ id: 1, title: 'b', dueDate: null }),
    task({ id: 2, title: 'a 10', dueDate: '2026-12-20T00:00:00.000Z' }),
    task({ id: 3, title: 'A 2', dueDate: '2026-12-19T10:00:00.000Z' }),
    task({ id: 4, title: 'c', dueDate: '2026-12-20T00:00:00.000Z' }),
  ];
  it('by due date: none goes last both ways, the newest id wins a tie', () => {
    expect(ids(sortTasks(tasks, { sort: 'dueDate', order: 'asc' }))).toEqual([3, 4, 2, 1]);
    expect(ids(sortTasks(tasks, { sort: 'dueDate', order: 'desc' }))).toEqual([4, 2, 3, 1]);
  });
  it('a task due at a time comes before one that has the whole same day', () => {
    const day = task({ id: 9, dueDate: '2026-12-20T00:00:00.000Z' });
    const time = task({ id: 8, dueDate: '2026-12-20T17:30:00.000Z' });
    const nextDay = task({ id: 7, dueDate: '2026-12-21T09:00:00.000Z' });
    const order = { sort: 'dueDate', order: 'asc' } as const;
    expect(ids(sortTasks([day, nextDay, time], order))).toEqual([8, 9, 7]);
  });
  it('by title as text with numbers in order', () => {
    expect(ids(sortTasks(tasks, { sort: 'title', order: 'asc' }))).toEqual([3, 2, 1, 4]);
  });
});

it('buildView cuts out the page and counts before and after the filters', () => {
  const tasks = [
    ...Array.from({ length: 11 }, (_, i) => task({ id: i + 1 })),
    task({ id: 99, status: 'DONE' }),
  ];
  expect(buildView(tasks, params({ page: 2 }))).toMatchObject({ total: 11, all: 12, pages: 2 });
  expect(ids(buildView(tasks, params({ page: 2 })).rows)).toEqual([1]);
  expect(buildView(tasks, params({ page: 3 })).rows).toEqual([]);
});
