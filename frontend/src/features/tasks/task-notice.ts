import { shortName } from '@/features/clients/pool-claim';
import { isUnknownOutcome } from '@/features/deals/deal-form';
import { filterTasks, type TasksPageParams } from '@/features/tasks/tasks-query';
import type { ActionOutcome } from '@/lib/action-runner';
import type { TaskUpdateResult } from '@/features/tasks/task-update';
import type { Task, TaskStatus } from '@/lib/api/endpoints/tasks';
import { TASK_STATUS_LABELS } from '@/lib/labels';

// What the Tasks page says after a write. Pure. The server's own text is never shown for a 5xx.

export interface TaskNotice {
  tone: 'success' | 'warning' | 'error';
  message: string;
}

/** What decides whether a task is in the list on screen. */
export type Listed = Pick<Task, 'title' | 'status'> & { assigneeId: number };

/** What to add when the list on screen hides the task, so it does not look lost; '' if it does not. */
export type HiddenNote = (task: Listed) => string;

export const toListed = (task: Task): Listed => ({ ...task, assigneeId: task.assignee.id });

// The note of the Tasks page.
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
  /** The task as it was sent. */
  draft: Listed,
  hidden: HiddenNote,
): CreateTaskResult {
  const what = shortName(draft.title);
  if (outcome.ok) {
    const message = `${what} was created.${hidden(outcome.data)}`;
    return { kind: 'settled', notice: { tone: 'success', message } };
  }
  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    const elsewhere = hidden(draft) ? ' The current list would not show it, so look wider.' : '';
    const message = `Could not confirm that ${what} was created. The list was refreshed; check it before sending the form again, because a second submit can create a duplicate.${elsewhere}`;
    return { kind: 'settled', notice: { tone: 'warning', message } };
  }
  switch (error.kind) {
    case 'not_found':
      return {
        kind: 'refused',
        message: 'The deal or the assignee is no longer available, so the task was not created.',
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

const GONE = 'This task is no longer available to you, so it was not changed.';

// After choosing a status in the list.
export function statusNotice(
  result: TaskUpdateResult,
  task: Pick<Task, 'title'>,
  status: TaskStatus,
  hidden: HiddenNote,
): TaskNotice {
  const what = shortName(task.title);
  const label = TASK_STATUS_LABELS[status];
  switch (result.kind) {
    case 'saved':
      return {
        tone: 'success',
        message: `${what}: the status is now “${label}”.${hidden(toListed(result.task))}`,
      };
    case 'not_saved':
      return {
        tone: 'warning',
        message: `The status of ${what} was not changed. It is still “${TASK_STATUS_LABELS[result.task.status]}”; you can try again.`,
      };
    case 'unsure':
      return {
        tone: 'warning',
        message: `Could not confirm that the status of ${what} was changed. Check the list; choosing the same status again is safe.`,
      };
    case 'refused':
      return {
        tone: 'error',
        message: result.error.kind === 'not_found' ? GONE : result.error.message,
      };
  }
}

// After "Save changes" in the task's dialog.
export function savedNotice(task: Task, hidden: HiddenNote): TaskNotice {
  const message = `${shortName(task.title)} was saved.${hidden(toListed(task))}`;
  return { tone: 'success', message };
}

// A save that did not go through: the dialog stays open with what was typed.
export function editNotice(result: Exclude<TaskUpdateResult, { kind: 'saved' }>): TaskNotice {
  switch (result.kind) {
    case 'not_saved':
      return {
        tone: 'warning',
        message: 'The changes were not saved. Your input is kept: try again.',
      };
    case 'unsure':
      return {
        tone: 'warning',
        message:
          'Could not confirm that the changes were saved. Your input is kept: check the connection and try again. Saving the same values twice is safe.',
      };
    case 'refused':
      switch (result.error.kind) {
        case 'not_found':
          return {
            tone: 'error',
            message: 'The task or the new assignee is no longer available, so nothing was saved.',
          };
        case 'forbidden':
          return {
            tone: 'error',
            message: 'A task without a deal can only be yours. Nothing was saved.',
          };
        case 'validation':
          return {
            tone: 'error',
            message: 'The server did not accept the data. Check the fields and try again.',
          };
        case 'conflict':
          return { tone: 'error', message: REASSIGN_FIRST };
        default:
          return { tone: 'error', message: result.error.message };
      }
  }
}

// The API's 409: a closed task cannot be reopened for someone who left the client.
export const REASSIGN_FIRST =
  'The assignee no longer works with this client. To reopen the task, choose another assignee and save.';
