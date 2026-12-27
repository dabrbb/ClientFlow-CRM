import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { taskStatusValues } from '@/api/schema';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { ConfirmDiscardDialog } from '@/features/clients/ConfirmDiscardDialog';
import { UnsavedChangesGuard } from '@/features/clients/UnsavedChangesGuard';
import {
  fieldErrorsFromApi,
  firstError,
  shownErrors,
  textFromTask,
  toUpdateBody,
  validateEdit,
  type TaskField,
  type TaskFormErrors,
} from '@/features/tasks/task-form';
import {
  editNotice,
  savedNotice,
  type HiddenNote,
  type TaskNotice,
} from '@/features/tasks/task-notice';
import { updateTask, type TaskUpdateResult } from '@/features/tasks/task-update';
import { focusTaskField } from '@/features/tasks/task-dom';
import { AssigneeField, TaskTextFields } from '@/features/tasks/TaskFields';
import { useAssignees } from '@/features/tasks/use-assignees';
import {
  tasksApi,
  type Task,
  type TaskStatus,
  type UpdateTaskBody,
} from '@/lib/api/endpoints/tasks';
import { useAuth } from '@/lib/auth/use-auth';
import { formatDueDate, isDateOnly } from '@/lib/format';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { useApiAction } from '@/lib/use-api-action';

const STATUS_ID = 'task-status';

/** What the dialog was opened for. */
export interface TaskEditing {
  task: Task;
  /** A status to start with other than the task's own, and why the form was opened with it. */
  status?: TaskStatus;
  notice?: string;
  /** A new value starts a new form. */
  key: number;
}

// The dialog with everything about one task, all of it editable except the deal. It stays mounted
// with its last task while it closes, so its content does not vanish before the animation ends.
export function EditTaskDialog({
  editing,
  open,
  hidden,
  onClose,
  onSettled,
  focusAfterClose,
  onDirtyChange,
}: {
  editing: TaskEditing | null;
  open: boolean;
  hidden: HiddenNote;
  onClose: () => void;
  /** Saved: show the notice and load the list once. */
  onSettled: (notice: TaskNotice) => void;
  focusAfterClose: () => HTMLElement | null;
  /** Given by a page that asks about everything unsaved itself; without it the dialog asks. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [dirty, setDirty] = useState(false);
  const save = useApiAction(({ id, body }: { id: number; body: UpdateTaskBody }) =>
    updateTask(tasksApi, id, body),
  );

  const unsaved = open && dirty;
  useEffect(() => {
    onDirtyChange?.(unsaved);
    return () => onDirtyChange?.(false);
  }, [unsaved, onDirtyChange]);

  const leave = () => {
    if (save.pending) return;
    if (dirty) setConfirm(true);
    else onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && leave()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          focusAfterClose()?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Task</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {editing?.task.deal ? `Deal: ${editing.task.deal.title}` : 'No deal'}
          </DialogDescription>
        </DialogHeader>
        {editing && (
          <EditTaskForm
            key={editing.key}
            editing={editing}
            hidden={hidden}
            pending={save.pending}
            submit={async (id, body) => {
              const outcome = await save.run({ id, body });
              // updateTask never fails; `null` means nothing was sent.
              return outcome?.ok ? outcome.data : null;
            }}
            onDirtyChange={setDirty}
            onCancel={leave}
            onSaved={(notice) => {
              setDirty(false);
              onClose();
              onSettled(notice);
            }}
          />
        )}
        <UnsavedChangesGuard
          when={unsaved && !onDirtyChange}
          description="You have unsaved changes to this task. If you leave now, they will be lost."
        />
        <ConfirmDiscardDialog
          open={confirm}
          title="Discard your changes?"
          description="The changes you made to this task have not been saved."
          keepLabel="Keep editing"
          discardLabel="Discard changes"
          onKeep={() => setConfirm(false)}
          onDiscard={() => {
            setConfirm(false);
            setDirty(false);
            onClose();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditTaskForm({
  editing,
  hidden,
  pending,
  submit,
  onDirtyChange,
  onCancel,
  onSaved,
}: {
  editing: TaskEditing;
  hidden: HiddenNote;
  pending: boolean;
  submit: (id: number, body: UpdateTaskBody) => Promise<TaskUpdateResult | null>;
  onDirtyChange: (dirty: boolean) => void;
  onCancel: () => void;
  onSaved: (notice: TaskNotice) => void;
}) {
  const { user } = useAuth();
  const selfId = user?.id ?? null;
  // The task as the server has it: what "changed" is measured against.
  const [task, setTask] = useState(editing.task);
  const [text, setText] = useState(() => textFromTask(editing.task));
  const [status, setStatus] = useState<TaskStatus>(editing.status ?? editing.task.status);
  const [assigneeId, setAssigneeId] = useState(editing.task.assignee.id);
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<TaskFormErrors>({});
  const [notice, setNotice] = useState<(TaskNotice & { key: number }) | null>(
    editing.notice ? { tone: 'warning', message: editing.notice, key: 0 } : null,
  );

  const assignees = useAssignees(task.deal && { dealId: task.deal.id });
  const allowed = assignees.options?.map((person) => person.id) ?? null;
  const former =
    allowed !== null && !allowed.includes(task.assignee.id) ? task.assignee : undefined;

  const body = toUpdateBody(task, { text, status, assigneeId });
  const dirty = Object.keys(body).length > 0;
  const local = validateEdit(task, body, text, former !== undefined);
  const errors = shownErrors(local, server, submitted);

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const say = (next: TaskNotice) =>
    setNotice((current) => ({ ...next, key: (current?.key ?? 0) + 1 }));
  const clearServer = (field: TaskField) =>
    setServer((current) => ({ ...current, [field]: undefined }));

  const onSubmit = async () => {
    if (pending || !dirty) return;
    setSubmitted(true);
    const wrong = firstError(local);
    if (wrong) {
      focusTaskField(wrong);
      return;
    }
    const result = await submit(task.id, body);
    if (result === null) return;
    if (result.kind === 'saved') {
      onSaved(savedNotice(result.task, hidden));
      return;
    }
    // What was typed stays; what counts as a change is measured against the real task.
    if (result.kind === 'not_saved') setTask(result.task);
    if (result.kind === 'refused') {
      const fromApi = fieldErrorsFromApi(result.error);
      setServer(fromApi.fields);
      const field = firstError(fromApi.fields);
      if (fromApi.fields.assigneeId) assignees.reload();
      if (field) {
        setNotice(null);
        focusTaskField(field);
        return;
      }
    }
    say(editNotice(result));
  };

  const due = task.dueDate === null ? null : new Date(task.dueDate);
  return (
    <form
      noValidate
      aria-busy={pending}
      className="grid min-w-0 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit();
      }}
    >
      {notice && (
        <ActionNotice
          key={notice.key}
          tone={notice.tone}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}
      <TaskTextFields
        text={text}
        errors={errors}
        pending={pending}
        dueHint={
          due && task.dueDate && !isDateOnly(due)
            ? `Now ${formatDueDate(task.dueDate)}. The time is kept unless you change the date.`
            : undefined
        }
        onChange={(field, value) => {
          setText((current) => ({ ...current, [field]: value }));
          clearServer(field);
        }}
      />
      <div className="grid gap-1.5">
        <Label htmlFor={STATUS_ID}>Status</Label>
        <Select
          value={status}
          disabled={pending}
          onValueChange={(next) => setStatus(next as TaskStatus)}
        >
          <SelectTrigger id={STATUS_ID} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {taskStatusValues.map((value) => (
              <SelectItem key={value} value={value}>
                {TASK_STATUS_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <AssigneeField
        assignees={assignees}
        value={assigneeId}
        selfId={selfId}
        former={former}
        pending={pending}
        error={errors.assigneeId}
        hint={
          task.deal
            ? 'Choose another manager of this client to hand the task over.'
            : user?.role === 'ADMIN'
              ? 'Without a deal, anyone.'
              : 'A task without a deal can only be yours.'
        }
        onChange={(id) => {
          setAssigneeId(id);
          clearServer('assigneeId');
        }}
      />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || !dirty}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {pending ? 'Saving…' : 'Save changes'}
        </Button>
      </DialogFooter>
    </form>
  );
}
