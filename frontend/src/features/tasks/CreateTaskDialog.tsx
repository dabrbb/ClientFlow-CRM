import { useRef, useState, type ComponentProps } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ActionNotice } from '@/features/clients/ActionNotice';
import {
  chooseAssignee,
  EMPTY_TASK,
  fieldErrorsFromApi,
  firstError,
  shownErrors,
  toCreateBody,
  validateText,
  type TaskField,
  type TaskFormErrors,
} from '@/features/tasks/task-form';
import { createTaskResult, type HiddenNote, type TaskNotice } from '@/features/tasks/task-notice';
import { TaskDealPicker } from '@/features/tasks/TaskDealPicker';
import { focusTaskField } from '@/features/tasks/task-dom';
import { AssigneeField, TaskTextFields } from '@/features/tasks/TaskFields';
import { useAssignees } from '@/features/tasks/use-assignees';
import type { ActionOutcome } from '@/lib/action-runner';
import { dealsApi, type Deal } from '@/lib/api/endpoints/deals';
import { tasksApi, type CreatedTask, type CreateTaskBody } from '@/lib/api/endpoints/tasks';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

// The "New task" button and its dialog. The request lives here, outside the form, so the dialog can
// refuse to close while it is in flight. A refused request keeps the form open; a created task, and
// an answer that does not say whether it was created, close it and go to `onSettled`.
//
// With `deal` the task is for that deal: there is no chooser and the deals are not loaded.
export function CreateTaskDialog({
  deal,
  hidden,
  onSettled,
  focusAfterSettled,
}: {
  deal?: Deal;
  hidden: HiddenNote;
  /** Show the notice and load the list once. */
  onSettled: (notice: TaskNotice) => void;
  focusAfterSettled: () => HTMLElement | null;
}) {
  const [open, setOpen] = useState(false);
  const settled = useRef(false);
  const create = useApiAction((body: CreateTaskBody) => tasksApi.create(body));
  const guarded = (event: Event) => {
    if (create.pending) event.preventDefault();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !create.pending && setOpen(next)}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden="true" />
          New task
        </Button>
      </DialogTrigger>
      <DialogContent
        onEscapeKeyDown={guarded}
        onPointerDownOutside={guarded}
        onInteractOutside={guarded}
        onCloseAutoFocus={(event) => {
          // Radix would put focus back on the button; after a result the page's message needs it.
          const target = settled.current ? focusAfterSettled() : null;
          settled.current = false;
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
          <DialogDescription>
            {deal
              ? 'Everyone who works with the client of this deal will see the task.'
              : 'With a deal, everyone who works with its client sees the task. Without one, only its assignee and admins do.'}
          </DialogDescription>
        </DialogHeader>
        <CreateTaskForm
          fixedDeal={deal}
          hidden={hidden}
          pending={create.pending}
          submit={create.run}
          onClose={() => setOpen(false)}
          onSettled={(notice) => {
            settled.current = true;
            setOpen(false);
            onSettled(notice);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// The deal chooser with its own loading, so the deals are asked for only where they are offered.
function LoadedDealPicker(props: Omit<ComponentProps<typeof TaskDealPicker>, 'deals'>) {
  const deals = useApiResource((signal) => dealsApi.list(signal));
  return <TaskDealPicker {...props} deals={deals} />;
}

// Mounted only while the dialog is open, so closing it clears everything.
function CreateTaskForm({
  fixedDeal,
  hidden,
  pending,
  submit,
  onClose,
  onSettled,
}: {
  fixedDeal?: Deal;
  hidden: HiddenNote;
  pending: boolean;
  submit: (body: CreateTaskBody) => Promise<ActionOutcome<CreatedTask> | null>;
  onClose: () => void;
  onSettled: (notice: TaskNotice) => void;
}) {
  const { user } = useAuth();
  const selfId = user?.id ?? null;
  const [text, setText] = useState(EMPTY_TASK);
  const [deal, setDeal] = useState<Deal | null>(fixedDeal ?? null);
  // A new value loads the deals again.
  const [dealsKey, setDealsKey] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<TaskFormErrors>({});
  const [notice, setNotice] = useState<{ message: string; key: number } | null>(null);

  const assignees = useAssignees(deal && { clientId: deal.client.id });
  const assigneeId = chooseAssignee(assignees.options, picked, selfId);
  // Not a mistake of the user: the client is in the pool and nobody can do its tasks.
  const nobody = assignees.options?.length === 0;

  const local: TaskFormErrors = validateText(text);
  if (assigneeId === null && !nobody) local.assigneeId = 'Choose an assignee.';
  const errors = shownErrors(local, server, submitted);

  const clearServer = (field: TaskField) =>
    setServer((current) => ({ ...current, [field]: undefined }));
  const refuse = (message: string) =>
    setNotice((current) => ({ message, key: (current?.key ?? 0) + 1 }));

  const onSubmit = async () => {
    if (pending || nobody) return;
    setSubmitted(true);
    const wrong = firstError(local);
    if (wrong || assigneeId === null) {
      focusTaskField(wrong ?? 'assigneeId');
      return;
    }

    // `null`: another submit is already running (a double click or a double Enter).
    const outcome = await submit(toCreateBody(text, assigneeId, deal?.id ?? null));
    if (outcome === null) return;
    const result = createTaskResult(
      outcome,
      { title: text.title, status: 'TODO', assigneeId },
      hidden,
    );
    if (result.kind === 'settled') {
      onSettled(result.notice);
      return;
    }
    if (outcome.ok) return;

    const fromApi = fieldErrorsFromApi(outcome.error);
    setServer(fromApi.fields);
    const field = firstError(fromApi.fields);
    if (field) focusTaskField(field);
    if (!field || fromApi.general.length > 0) {
      const again = outcome.error.kind === 'not_found' && !fixedDeal ? ' Choose again.' : '';
      refuse(fromApi.general.join(' ') || `${result.message}${again}`);
    } else setNotice(null);
    // The people or the deals are not what they were when the form opened.
    if (fromApi.fields.assigneeId || outcome.error.kind === 'not_found') assignees.reload();
    if (outcome.error.kind === 'not_found' && !fixedDeal) {
      setDeal(null);
      setDealsKey((key) => key + 1);
    }
  };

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
          tone="error"
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}
      <TaskTextFields
        text={text}
        errors={errors}
        pending={pending}
        onChange={(field, value) => {
          setText((current) => ({ ...current, [field]: value }));
          clearServer(field);
        }}
      />
      {fixedDeal ? (
        <div className="grid gap-2">
          <p className="text-sm leading-none font-medium">Deal</p>
          <p className="text-sm [overflow-wrap:anywhere]">
            {fixedDeal.title} ({fixedDeal.client.name})
          </p>
        </div>
      ) : (
        <LoadedDealPicker
          key={dealsKey}
          selected={deal}
          pending={pending}
          onSelect={(next) => {
            setDeal(next);
            clearServer('assigneeId');
          }}
        />
      )}
      <AssigneeField
        assignees={assignees}
        value={assigneeId}
        selfId={selfId}
        pending={pending}
        error={
          nobody
            ? 'This client has no active managers, so nobody can take the task. Assign a manager to the client first.'
            : errors.assigneeId
        }
        hint={
          deal
            ? 'A manager of the client of this deal.'
            : user?.role === 'ADMIN'
              ? 'Without a deal, anyone.'
              : 'A task without a deal can only be yours.'
        }
        onChange={(id) => {
          setPicked(id);
          clearServer('assigneeId');
        }}
      />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || nobody}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {pending ? 'Creating…' : 'Create task'}
        </Button>
      </DialogFooter>
    </form>
  );
}
