import type { ReactNode } from 'react';
import { EmptyValue, SortableHead } from '@/components/table-parts';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { isOverdue } from '@/features/tasks/task-rules';
import type { TaskSort, TasksPageParams } from '@/features/tasks/tasks-query';
import { TaskStatusMenu } from '@/features/tasks/TaskStatusMenu';
import type { Task, TaskStatus } from '@/lib/api/endpoints/tasks';
import { formatDate, formatDueDate } from '@/lib/format';
import { cn } from '@/lib/utils';

// The title and the status are always there. The due date gets its column at sm, the deal and the
// assignee at lg; until then they are lines under the title.
const COLUMNS = {
  title: '',
  status: 'w-[124px] sm:w-32',
  due: 'hidden w-44 sm:table-cell',
  deal: 'hidden w-[20%] lg:table-cell',
  assignee: 'hidden w-[14%] lg:table-cell',
  created: 'hidden w-32 xl:table-cell',
} as const;

export type DealLinkRenderer = (deal: NonNullable<Task['deal']>, children: ReactNode) => ReactNode;

export interface TaskActions {
  /** The task being changed; null when idle. */
  savingId: number | null;
  onStatus: (task: Task, status: TaskStatus) => void;
  onOpen: (task: Task) => void;
}

export const openButtonId = (id: number) => `open-task-${id}`;

function DueDate({ task, now }: { task: Task; now: Date }) {
  if (task.dueDate === null) return <EmptyValue />;
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      <span>{formatDueDate(task.dueDate)}</span>
      {isOverdue(task, now) && <span className="font-medium text-destructive">Overdue</span>}
    </span>
  );
}

function Assignee({ task, selfId }: { task: Task; selfId: number | null }) {
  return (
    <>
      {task.assignee.name}
      {task.assignee.id === selfId && ' (You)'}
    </>
  );
}

export function TasksTable({
  tasks,
  now,
  selfId,
  showAssignee,
  sorting,
  onSort,
  dealLink,
  actions,
}: {
  tasks: readonly Task[];
  /** The moment "overdue" is judged by. */
  now: Date;
  selfId: number | null;
  /** Off in "My tasks", where it is always the same person. */
  showAssignee: boolean;
  sorting: Pick<TasksPageParams, 'sort' | 'order'>;
  onSort: (column: TaskSort) => void;
  dealLink: DealLinkRenderer;
  actions: TaskActions;
}) {
  const head = { sorting, onSort };
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <SortableHead column="title" label="Title" className={COLUMNS.title} {...head} />
          <TableHead className={COLUMNS.status}>Status</TableHead>
          <SortableHead column="dueDate" label="Due" className={COLUMNS.due} {...head} />
          <TableHead className={COLUMNS.deal}>Deal</TableHead>
          {showAssignee && <TableHead className={COLUMNS.assignee}>Assignee</TableHead>}
          <SortableHead column="createdAt" label="Created" className={COLUMNS.created} {...head} />
        </TableRow>
      </TableHeader>
      <TableBody>
        {tasks.map((task) => {
          const deal = task.deal && dealLink(task.deal, task.deal.title);
          return (
            <TableRow key={task.id}>
              <TableCell className={cn(COLUMNS.title, 'whitespace-normal')}>
                <button
                  type="button"
                  id={openButtonId(task.id)}
                  className="rounded-sm text-left font-medium [overflow-wrap:anywhere] hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  onClick={() => actions.onOpen(task)}
                >
                  {task.title}
                </button>
                {task.description && (
                  <span className="mt-0.5 line-clamp-2 text-xs [overflow-wrap:anywhere] text-muted-foreground">
                    {task.description}
                  </span>
                )}
                <span className="mt-1 grid gap-0.5 text-xs text-muted-foreground lg:hidden">
                  {task.dueDate !== null && (
                    <span className="sm:hidden">
                      <DueDate task={task} now={now} />
                    </span>
                  )}
                  {deal && <span className="[overflow-wrap:anywhere]">Deal: {deal}</span>}
                  {showAssignee && (
                    <span className="[overflow-wrap:anywhere]">
                      Assignee: <Assignee task={task} selfId={selfId} />
                    </span>
                  )}
                </span>
              </TableCell>
              <TableCell className={COLUMNS.status}>
                <TaskStatusMenu
                  task={task}
                  saving={actions.savingId === task.id}
                  disabled={actions.savingId !== null}
                  onStatus={(status) => actions.onStatus(task, status)}
                />
              </TableCell>
              <TableCell className={cn(COLUMNS.due, 'whitespace-normal text-muted-foreground')}>
                <DueDate task={task} now={now} />
              </TableCell>
              <TableCell className={COLUMNS.deal}>
                {deal ? <span className="block truncate">{deal}</span> : <EmptyValue />}
              </TableCell>
              {showAssignee && (
                <TableCell className={COLUMNS.assignee}>
                  <span className="block truncate" title={task.assignee.name}>
                    <Assignee task={task} selfId={selfId} />
                  </span>
                </TableCell>
              )}
              <TableCell className={cn(COLUMNS.created, 'text-muted-foreground')}>
                {formatDate(task.createdAt)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

export function TasksTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="grid gap-5 p-4">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex justify-between gap-4">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}
