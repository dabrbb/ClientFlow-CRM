import { isUnknownOutcome } from '@/features/deals/deal-form';
import type { Task, UpdateTaskBody } from '@/lib/api/endpoints/tasks';
import { toApiError, type ApiError } from '@/lib/api/errors';

// One change of a task, followed to a clear answer.

export type TaskUpdateResult =
  | { kind: 'saved'; task: Task }
  /** The answer was lost, and the task read afterwards does not have the change. */
  | { kind: 'not_saved'; task: Task }
  /** The answer was lost and the task could not be read either. */
  | { kind: 'unsure' }
  /** The API said no; nothing changed. */
  | { kind: 'refused'; error: ApiError };

// Whether the task has everything the body asked for.
export function hasChange(task: Task, body: UpdateTaskBody): boolean {
  const day = body.dueDate ? new Date(body.dueDate).getTime() : null;
  return (
    (body.title === undefined || task.title === body.title) &&
    (body.description === undefined || task.description === body.description) &&
    (body.status === undefined || task.status === body.status) &&
    (body.assigneeId === undefined || task.assignee.id === body.assigneeId) &&
    (body.dueDate === undefined ||
      (task.dueDate === null ? null : new Date(task.dueDate).getTime()) === day)
  );
}

// Exactly one PATCH. When its outcome is unknown (network, timeout, 5xx) the task is read once and
// its real state decides; the PATCH is never repeated here. Never rejects.
export async function updateTask(
  api: {
    update: (id: number, body: UpdateTaskBody) => Promise<Task>;
    get: (id: number) => Promise<Task>;
  },
  id: number,
  body: UpdateTaskBody,
): Promise<TaskUpdateResult> {
  try {
    return { kind: 'saved', task: await api.update(id, body) };
  } catch (cause) {
    const error = toApiError(cause);
    if (!isUnknownOutcome(error)) return { kind: 'refused', error };
  }
  try {
    const task = await api.get(id);
    return { kind: hasChange(task, body) ? 'saved' : 'not_saved', task };
  } catch {
    return { kind: 'unsure' };
  }
}
