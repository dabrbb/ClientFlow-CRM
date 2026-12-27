import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { dealTasks } from '@/features/tasks/deal-tasks';
import { openButtonId } from '@/features/tasks/task-dom';
import { isOverdue } from '@/features/tasks/task-rules';
import type { TaskActions } from '@/features/tasks/TasksTable';
import { TaskStatusMenu } from '@/features/tasks/TaskStatusMenu';
import type { Task } from '@/lib/api/endpoints/tasks';
import { getErrorMessage } from '@/lib/api/errors';
import { formatDueDate } from '@/lib/format';
import type { ApiResource } from '@/lib/use-api-resource';

function TaskItem({
  task,
  now,
  selfId,
  actions,
}: {
  task: Task;
  now: Date;
  selfId: number | null;
  actions: TaskActions;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="grid min-w-0 gap-1">
        <button
          type="button"
          id={openButtonId(task.id)}
          className="justify-self-start rounded-sm text-left text-sm font-medium [overflow-wrap:anywhere] hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={() => actions.onOpen(task)}
        >
          {task.title}
        </button>
        <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>{task.dueDate ? `Due ${formatDueDate(task.dueDate)}` : 'No due date'}</span>
          {isOverdue(task, now) && <span className="font-medium text-destructive">Overdue</span>}
          <span className="[overflow-wrap:anywhere]">
            {task.assignee.name}
            {task.assignee.id === selfId && ' (You)'}
          </span>
        </span>
      </div>
      <TaskStatusMenu
        task={task}
        saving={actions.savingId === task.id}
        disabled={actions.savingId !== null}
        onStatus={(status) => actions.onStatus(task, status)}
      />
    </li>
  );
}

// The "Tasks" section of a deal for one load. Its own request, its own states: a failure here never
// touches the deal card or the notes. It takes the resource as a prop and holds no hooks.
export function DealTasksCard({
  resource,
  dealId,
  selfId,
  showClosed,
  onShowClosed,
  actions,
  action,
  notice,
}: {
  /** Every task the user may see; the tasks of this deal are picked here. */
  resource: Pick<ApiResource<Task[]>, 'status' | 'data' | 'error' | 'reload'>;
  dealId: number;
  selfId: number | null;
  showClosed: boolean;
  onShowClosed: (show: boolean) => void;
  actions: TaskActions;
  /** Next to the heading (the New task button). */
  action: ReactNode;
  /** The answer to the last write. */
  notice?: ReactNode;
}) {
  const { status, data, error, reload } = resource;

  let body;
  if (data !== null) {
    const { open, closed } = dealTasks(data, dealId);
    const now = new Date();
    const list = (label: string, tasks: Task[]) => (
      <ul className="divide-y" aria-label={label}>
        {tasks.map((task) => (
          <TaskItem key={task.id} task={task} now={now} selfId={selfId} actions={actions} />
        ))}
      </ul>
    );
    body = (
      <>
        {open.length > 0 ? (
          list('Open tasks', open)
        ) : (
          <p className="text-sm text-muted-foreground">
            {closed.length > 0 ? 'No open tasks.' : 'No tasks yet.'}
          </p>
        )}
        {closed.length > 0 && (
          <>
            <div>
              <Button
                variant="ghost"
                size="sm"
                className="-ml-2"
                aria-expanded={showClosed}
                onClick={() => onShowClosed(!showClosed)}
              >
                {showClosed ? 'Hide closed' : `Show closed (${closed.length})`}
              </Button>
            </div>
            {showClosed && list('Closed tasks', closed)}
          </>
        )}
      </>
    );
  } else if (status === 'error') {
    body = (
      <div className="grid gap-3" role="alert">
        <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
        <div>
          <Button variant="outline" size="sm" onClick={reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div role="status" aria-label="Loading tasks" className="grid gap-3">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/5" />
      </div>
    );
  }

  return (
    <Card aria-busy={status === 'loading'}>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 className="text-base font-medium">Tasks</h3>
          {action}
        </div>
        {notice}
        {body}
      </CardContent>
    </Card>
  );
}
