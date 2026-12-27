import { shortName } from '@/features/clients/pool-claim';
import { isUnknownOutcome } from '@/features/deals/deal-form';
import { filterTasks, type TasksPageParams } from '@/features/tasks/tasks-query';
import type { ActionOutcome } from '@/lib/action-runner';
import type { Task } from '@/lib/api/endpoints/tasks';

// What the Tasks page says after a write. Pure. The server's own text is never shown for a 5xx.

export interface TaskNotice {
  tone: 'success' | 'warning' | 'error';
  message: string;
}

/** What decides whether a task is in the list on screen. */
type Listed = Pick<Task, 'title' | 'status'> & { assigneeId: number };

// Added to a success when the list on screen does not show the task, so it does not look lost.
export function hiddenNote(task: Listed, params: TasksPageParams, selfId: number | null): string {
  const inScope = params.scope === 'all' || task.assigneeId === selfId;
  const shown = inScope && filterTasks([task], params).length > 0;
  return shown ? '' : ' It is not in the current list.';
}

export type CreateTaskResult =
  /** The dialog closes, the page shows the notice and loads the list once. */
  | { kind: 'settled'; notice: TaskNotice }
  /** Nothing was created: the dialog stays with what was typed. */
  | { kind: 'refused'; message: string };

export function createTaskResult(
  outcome: ActionOutcome<Listed>,
  title: string,
  params: TasksPageParams,
  selfId: number | null,
): CreateTaskResult {
  const what = shortName(title);
  if (outcome.ok) {
    const message = `${what} was created.${hiddenNote(outcome.data, params, selfId)}`;
    return { kind: 'settled', notice: { tone: 'success', message } };
  }
  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    const message = `Could not confirm that ${what} was created. The list was refreshed; check it (All tasks shows more) before sending the form again, because a second submit can create a duplicate.`;
    return { kind: 'settled', notice: { tone: 'warning', message } };
  }
  switch (error.kind) {
    case 'not_found':
      return {
        kind: 'refused',
        message:
          'The deal or the assignee is no longer available, so the task was not created. Choose again.',
      };
    case 'forbidden':
      return {
        kind: 'refused',
        message: 'You can give a task without a deal only to yourself. The task was not created.',
      };
    case 'validation':
      return {
        kind: 'refused',
        message: 'The server did not accept the data. Check the fields and try again.',
      };
    default:
      return { kind: 'refused', message: error.message };
  }
}
