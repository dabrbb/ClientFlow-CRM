import type { TaskField } from '@/features/tasks/task-form';

// Ids of the elements that focus is sent to. Only one task form is ever open, so its ids are fixed.

export const TASK_FIELD_IDS: Record<TaskField, string> = {
  title: 'task-title',
  description: 'task-description',
  dueDate: 'task-due',
  assigneeId: 'task-assignee',
};

// The inputs are disabled while a request runs; wait for the re-enabled ones.
export const focusTaskField = (field: TaskField) =>
  requestAnimationFrame(() => document.getElementById(TASK_FIELD_IDS[field])?.focus());

export const openButtonId = (id: number) => `open-task-${id}`;
