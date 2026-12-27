import { compareValues } from '@/features/deals/deals-query';
import type { HiddenNote } from '@/features/tasks/task-notice';
import { isOpenTask } from '@/features/tasks/task-rules';
import { sortTasks } from '@/features/tasks/tasks-query';
import type { Task } from '@/lib/api/endpoints/tasks';

// The tasks of one deal: the open ones with the soonest deadline first, the closed ones with the
// last changed first.
export function dealTasks(
  tasks: readonly Task[],
  dealId: number,
): { open: Task[]; closed: Task[] } {
  const own = tasks.filter((task) => task.deal?.id === dealId);
  return {
    open: sortTasks(own.filter(isOpenTask), { sort: 'dueDate', order: 'asc' }),
    closed: own
      .filter((task) => !isOpenTask(task))
      .sort((a, b) => compareValues(a.updatedAt, b.updatedAt, 'desc', false) || b.id - a.id),
  };
}

// What a message adds when the closed tasks are folded away and the task has just become one.
export const closedNote =
  (showClosed: boolean): HiddenNote =>
  (task) =>
    showClosed || isOpenTask(task) ? '' : ' It is now among the closed tasks.';
