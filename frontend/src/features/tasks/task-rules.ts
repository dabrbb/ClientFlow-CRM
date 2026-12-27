import type { Task, TaskStatus } from '@/lib/api/endpoints/tasks';
import { isDateOnly } from '@/lib/format';

// What "open" and "overdue" mean, shared by the Dashboard and the Tasks page.

const OPEN_TASK_STATUSES: ReadonlySet<TaskStatus> = new Set(['TODO', 'IN_PROGRESS']);

export function isOpenTask(task: Pick<Task, 'status'>): boolean {
  return OPEN_TASK_STATUSES.has(task.status);
}

const DAY_MS = 24 * 60 * 60 * 1000;

// The moment (in ms) a task runs out of time: the end of the UTC day for a task due on a day, the
// exact time for one that has it. null without a due date.
export function deadline(task: Pick<Task, 'dueDate'>): number | null {
  if (task.dueDate === null) return null;
  const due = new Date(task.dueDate);
  return due.getTime() + (isDateOnly(due) ? DAY_MS : 0);
}

// A task due on a day (no time) is late only once that UTC day is over, so it is never both
// "due today" and overdue. A task due at an exact time is late right after it.
export function isOverdue(task: Pick<Task, 'status' | 'dueDate'>, now: Date): boolean {
  const end = deadline(task);
  if (!isOpenTask(task) || end === null || task.dueDate === null) return false;
  // The end of a day is already the next day; an exact time is still in time.
  return isDateOnly(new Date(task.dueDate)) ? now.getTime() >= end : now.getTime() > end;
}
