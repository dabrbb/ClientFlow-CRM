import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { Person, TaskField, TaskText, TaskTextField } from '@/features/tasks/task-form';
import { getErrorMessage } from '@/lib/api/errors';
import type { Assignees } from '@/features/tasks/use-assignees';

// The fields shared by the "new task" and "edit task" forms, without state. Only one of the two
// forms is ever open, so the ids can be fixed.

export const TASK_FIELD_IDS: Record<TaskField, string> = {
  title: 'task-title',
  description: 'task-description',
  dueDate: 'task-due',
  assigneeId: 'task-assignee',
};

// The inputs are disabled while a request runs; wait for the re-enabled ones.
export const focusTaskField = (field: TaskField) =>
  requestAnimationFrame(() => document.getElementById(TASK_FIELD_IDS[field])?.focus());

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={`${id}-error`} className="text-sm text-destructive">
      {text}
    </p>
  ) : null;
}

export function TaskTextFields({
  text,
  errors,
  pending,
  dueHint = 'Optional. The day ends at midnight UTC.',
  onChange,
}: {
  text: TaskText;
  errors: Partial<Record<TaskTextField, string>>;
  pending: boolean;
  dueHint?: string;
  onChange: (field: TaskTextField, value: string) => void;
}) {
  const props = (field: TaskTextField) => {
    const id = TASK_FIELD_IDS[field];
    return {
      id,
      value: text[field],
      disabled: pending,
      'aria-invalid': errors[field] ? true : undefined,
      'aria-describedby': errors[field] ? `${id}-hint ${id}-error` : `${id}-hint`,
    };
  };
  const hint = (field: TaskTextField, content: string) => (
    <p id={`${TASK_FIELD_IDS[field]}-hint`} className="text-xs text-muted-foreground">
      {content}
    </p>
  );

  return (
    <>
      <div className="grid gap-1.5">
        <Label htmlFor={TASK_FIELD_IDS.title}>Title</Label>
        <Input
          {...props('title')}
          autoComplete="off"
          aria-required
          onChange={(event) => onChange('title', event.target.value)}
        />
        {hint('title', 'Required, 2 to 100 characters.')}
        <FieldError id={TASK_FIELD_IDS.title} text={errors.title} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={TASK_FIELD_IDS.description}>Description</Label>
        <Textarea
          {...props('description')}
          className="max-h-60"
          onChange={(event) => onChange('description', event.target.value)}
        />
        {hint('description', 'Optional, 2 to 1000 characters.')}
        <FieldError id={TASK_FIELD_IDS.description} text={errors.description} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={TASK_FIELD_IDS.dueDate}>Due date</Label>
        <Input
          {...props('dueDate')}
          type="date"
          onChange={(event) => onChange('dueDate', event.target.value)}
        />
        {hint('dueDate', dueHint)}
        <FieldError id={TASK_FIELD_IDS.dueDate} text={errors.dueDate} />
      </div>
    </>
  );
}

export function AssigneeField({
  assignees,
  value,
  selfId,
  former,
  hint,
  error,
  pending,
  onChange,
}: {
  assignees: Assignees;
  value: number | null;
  selfId: number | null;
  /** The person who has the task but may not be given it any more: shown, not offered to others. */
  former?: Person;
  hint: ReactNode;
  error?: string;
  pending: boolean;
  onChange: (id: number) => void;
}) {
  const id = TASK_FIELD_IDS.assigneeId;
  const { options } = assignees;
  const people = [...(former ? [former] : []), ...(options ?? [])];
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Assignee</Label>
      <Select
        value={value === null ? '' : String(value)}
        disabled={pending || people.length === 0}
        onValueChange={(next) => onChange(Number(next))}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
        >
          <SelectValue
            placeholder={
              options === null && !assignees.error ? 'Loading people…' : 'Choose an assignee'
            }
          />
        </SelectTrigger>
        <SelectContent>
          {people.map((person) => (
            <SelectItem key={person.id} value={String(person.id)}>
              {person.name}
              {person.id === selfId && ' (You)'}
              {person === former && ' (no longer works with this client)'}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
      {assignees.error && (
        <div className="flex flex-wrap items-center gap-2" role="alert">
          <p className="text-sm text-destructive">{getErrorMessage(assignees.error)}</p>
          <Button type="button" variant="outline" size="sm" onClick={assignees.reload}>
            Try again
          </Button>
        </div>
      )}
      <FieldError id={id} text={error} />
    </div>
  );
}
