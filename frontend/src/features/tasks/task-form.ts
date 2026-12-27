import { isRealDate } from '@/features/deals/deal-form';
import type { ApiError } from '@/lib/api/errors';
import type { CreateTaskBody } from '@/lib/api/endpoints/tasks';

// The task forms without React: what is wrong with the typed text, who can be the assignee, and
// what is sent. The limits mirror the API (CreateTaskDto, UpdateTaskDto), which stays the judge.

export interface TaskText {
  title: string;
  description: string;
  /** YYYY-MM-DD (a UTC day, like every due date in the app) or blank. */
  dueDate: string;
}
export type TaskTextField = keyof TaskText;
export type TaskField = TaskTextField | 'assigneeId';
export type TaskFormErrors = Partial<Record<TaskField, string>>;

export const EMPTY_TASK: TaskText = { title: '', description: '', dueDate: '' };

export const TASK_FIELDS: readonly TaskField[] = ['title', 'description', 'dueDate', 'assigneeId'];

// Lengths count UTF-16 units, like the API's validator.
function lengthError(text: string, noun: string, max: number): string | undefined {
  if (text.length < 2) return `The ${noun} must be at least 2 characters.`;
  if (text.length > max) return `The ${noun} must be at most ${max} characters.`;
  return undefined;
}

export function validateText(text: TaskText): TaskFormErrors {
  const errors: TaskFormErrors = {};
  const title = text.title.trim();
  const description = text.description.trim();
  const dueDate = text.dueDate.trim();
  const titleError = title === '' ? 'Enter the task title.' : lengthError(title, 'title', 100);
  if (titleError) errors.title = titleError;
  const descriptionError =
    description === '' ? undefined : lengthError(description, 'description', 1000);
  if (descriptionError) errors.description = descriptionError;
  if (dueDate !== '' && !isRealDate(dueDate)) {
    errors.dueDate = 'Enter a real date as YYYY-MM-DD.';
  }
  return errors;
}

export const firstError = (errors: TaskFormErrors): TaskField | null =>
  TASK_FIELDS.find((field) => errors[field] !== undefined) ?? null;

// ----- the assignee -----

export interface Person {
  id: number;
  name: string;
}

// Who is chosen in the "new task" form: the person picked, if they still may do it (the deal can
// change after the choice); otherwise me, if I may; otherwise nobody.
export function chooseAssignee(
  options: readonly Person[] | null,
  picked: number | null,
  selfId: number | null,
): number | null {
  if (options === null) return null;
  const allowed = (id: number | null) => options.some((person) => person.id === id);
  if (allowed(picked)) return picked;
  return allowed(selfId) ? selfId : null;
}

// ----- creating -----

export function toCreateBody(
  text: TaskText,
  assigneeId: number,
  dealId: number | null,
): CreateTaskBody {
  // A blank optional field and a missing deal are left out: the API refuses "" and null for them.
  const body: CreateTaskBody = { title: text.title.trim(), status: 'TODO', assigneeId };
  const description = text.description.trim();
  const dueDate = text.dueDate.trim();
  if (description) body.description = description;
  if (dueDate) body.dueDate = dueDate;
  if (dealId !== null) body.dealId = dealId;
  return body;
}

// ----- answers of the API -----

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// A 400 is a list of lines such as "title must be longer than ...": each goes to its field (the
// first one wins), the rest is general. The rule about the assignee has no field name in it.
export function fieldErrorsFromApi(error: ApiError): { fields: TaskFormErrors; general: string[] } {
  const fields: TaskFormErrors = {};
  const general: string[] = [];
  if (error.kind !== 'validation') return { fields, general };
  for (const line of error.messages.length > 0 ? error.messages : [error.message]) {
    if (line.startsWith('The assignee is not assigned')) {
      fields.assigneeId ??= 'This person no longer works with the client. Choose someone else.';
      continue;
    }
    const field = TASK_FIELDS.find((name) => line.startsWith(`${name} `));
    if (field) fields[field] ??= capitalize(line);
    else general.push(capitalize(line));
  }
  return { fields, general };
}
