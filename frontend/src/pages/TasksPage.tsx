import { useEffect, useRef, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { CreateTaskDialog } from '@/features/tasks/CreateTaskDialog';
import { EditTaskDialog, type TaskEditing } from '@/features/tasks/EditTaskDialog';
import { REASSIGN_FIRST, statusNotice, type TaskNotice } from '@/features/tasks/task-notice';
import { updateTask } from '@/features/tasks/task-update';
import { TasksContent } from '@/features/tasks/TasksContent';
import {
  cleared,
  filterTasks,
  sortToggle,
  withChange,
  type TaskScope,
  type TasksPageParams,
} from '@/features/tasks/tasks-query';
import { openButtonId } from '@/features/tasks/TasksTable';
import { TasksToolbar } from '@/features/tasks/TasksToolbar';
import { tasksApi, type Task, type TaskStatus } from '@/lib/api/endpoints/tasks';
import { useAuth } from '@/lib/auth/use-auth';
import { formatCount } from '@/lib/format';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/tasks');

const NOTICE_ID = 'tasks-notice';
const focusNotice = () => document.getElementById(NOTICE_ID);

const SCOPES: readonly { scope: TaskScope; label: string }[] = [
  { scope: 'mine', label: 'My tasks' },
  { scope: 'all', label: 'All tasks' },
];

function scopeText(scope: TaskScope, isAdmin: boolean): string {
  if (scope === 'mine') return 'Tasks assigned to you';
  return isAdmin ? 'All tasks' : 'Tasks on the deals of your clients, and your own';
}

// The list of one scope. Keyed by the scope, so switching never shows the other list's rows. The
// search, filter, sort and page are applied in the browser and never ask the API again.
function ScopedTasks({ params }: { params: TasksPageParams }) {
  const { user } = useAuth();
  const navigate = route.useNavigate();
  const resource = useApiResource((signal) =>
    tasksApi.list({ mine: params.scope === 'mine' }, signal),
  );
  const tasks = resource.data;
  const matching = tasks === null ? 0 : filterTasks(tasks, params).length;

  const [notice, setNotice] = useState<(TaskNotice & { key: number }) | null>(null);
  // A write says what happened and the list is loaded once.
  const onSettled = (next: TaskNotice) => {
    setNotice((previous) => ({ ...next, key: (previous?.key ?? 0) + 1 }));
    resource.reload();
  };

  // The dialog keeps its last task while it closes, so "open" is apart from "what".
  const [editing, setEditing] = useState<TaskEditing | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const saved = useRef(false);
  const openEditor = (next: Omit<TaskEditing, 'key'>) => {
    saved.current = false;
    setEditing((previous) => ({ ...next, key: (previous?.key ?? 0) + 1 }));
    setEditorOpen(true);
  };

  const statusChange = useApiAction(({ id, status }: { id: number; status: TaskStatus }) =>
    updateTask(tasksApi, id, { status }),
  );
  // The filters may change while the request runs; the answer is about the list on screen then.
  const latestParams = useRef(params);
  useEffect(() => {
    latestParams.current = params;
  });
  const onStatus = async (task: Task, status: TaskStatus) => {
    const outcome = await statusChange.run({ id: task.id, status });
    // `null`: another change is already running. updateTask itself never fails.
    if (!outcome?.ok) return;
    const result = outcome.data;
    if (result.kind === 'refused' && result.error.kind === 'conflict') {
      // The task can be handed over and reopened in one save: go straight there.
      openEditor({ task, status, notice: REASSIGN_FIRST });
      return;
    }
    onSettled(statusNotice(result, task, status, latestParams.current, user?.id ?? null));
  };

  // Each change is a history entry: Back undoes it.
  const change = (next: Partial<Omit<TasksPageParams, 'page'>>) =>
    void navigate({ search: (prev) => withChange(prev, next) });
  const onClear = () => void navigate({ search: (prev) => cleared(prev) });

  return (
    <>
      <TasksToolbar params={params} onChange={change} onClear={onClear} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-muted-foreground">
          {tasks !== null && (
            <>
              <span className="font-medium text-foreground tabular-nums">
                {formatCount(matching)}
              </span>
              {matching !== tasks.length && ` of ${formatCount(tasks.length)}`}{' '}
              {tasks.length === 1 ? 'task' : 'tasks'}
            </>
          )}
        </p>
        <CreateTaskDialog params={params} onSettled={onSettled} focusAfterSettled={focusNotice} />
      </div>
      {notice && (
        <ActionNotice
          key={notice.key}
          id={NOTICE_ID}
          tone={notice.tone}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}
      <TasksContent
        resource={resource}
        params={params}
        selfId={user?.id ?? null}
        onSort={(column) => change(sortToggle(params, column))}
        onPage={(page) => void navigate({ search: (prev) => ({ ...prev, page }) })}
        onClear={onClear}
        onAllStatuses={() => change({ status: 'ALL' })}
        actions={{
          savingId: statusChange.arg?.id ?? null,
          onStatus: (task, status) => void onStatus(task, status),
          onOpen: (task) => openEditor({ task }),
        }}
        dealLink={(deal, children) => (
          <Link
            to="/deals/$dealId"
            params={{ dealId: String(deal.id) }}
            className="rounded-sm text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {children}
          </Link>
        )}
      />
      <EditTaskDialog
        editing={editing}
        open={editorOpen}
        params={params}
        onClose={() => setEditorOpen(false)}
        onSettled={(next) => {
          saved.current = true;
          onSettled(next);
        }}
        focusAfterClose={() =>
          (saved.current ? focusNotice() : null) ??
          (editing && document.getElementById(openButtonId(editing.task.id)))
        }
      />
    </>
  );
}

export function TasksPage() {
  const { user } = useAuth();
  const params = route.useSearch();
  const navigate = route.useNavigate();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Tasks</h2>
          <p className="text-sm text-muted-foreground">
            {scopeText(params.scope, user?.role === 'ADMIN')}
          </p>
        </div>
        <div role="group" aria-label="Whose tasks" className="flex gap-1 rounded-lg bg-muted p-1">
          {SCOPES.map(({ scope, label }) => (
            <Button
              key={scope}
              size="sm"
              variant={params.scope === scope ? 'outline' : 'ghost'}
              aria-pressed={params.scope === scope}
              onClick={() => {
                if (scope !== params.scope) {
                  void navigate({ search: (prev) => withChange(prev, { scope }) });
                }
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <ScopedTasks key={params.scope} params={params} />
    </div>
  );
}
