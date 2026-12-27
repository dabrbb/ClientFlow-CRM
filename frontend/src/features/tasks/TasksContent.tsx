import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ClientsPagination } from '@/features/clients/ClientsPagination';
import { ListCard } from '@/features/clients/ListCard';
import {
  buildView,
  hasFilters,
  type TaskSort,
  type TasksPageParams,
} from '@/features/tasks/tasks-query';
import {
  TasksTable,
  TasksTableSkeleton,
  type DealLinkRenderer,
  type TaskActions,
} from '@/features/tasks/TasksTable';
import type { Task } from '@/lib/api/endpoints/tasks';
import type { ApiResource } from '@/lib/use-api-resource';

function Message({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid gap-3 p-6">
      <p className="text-sm text-muted-foreground">{children}</p>
      {action && <div>{action}</div>}
    </div>
  );
}

// The body of the Tasks page for one load. It takes the resource and the page state as props and
// holds no hooks, so each state can be rendered alone.
export function TasksContent({
  resource,
  params,
  selfId,
  onSort,
  onPage,
  onClear,
  onAllStatuses,
  dealLink,
  actions,
}: {
  resource: Pick<ApiResource<Task[]>, 'status' | 'data' | 'error' | 'reload'>;
  params: TasksPageParams;
  selfId: number | null;
  onSort: (column: TaskSort) => void;
  onPage: (page: number) => void;
  onClear: () => void;
  /** Show the closed tasks too: the way on when nothing is open. */
  onAllStatuses: () => void;
  dealLink: DealLinkRenderer;
  actions: TaskActions;
}) {
  const mine = params.scope === 'mine';
  return (
    <ListCard resource={resource} loadingLabel="Loading tasks" skeleton={<TasksTableSkeleton />}>
      {(tasks) => {
        const view = buildView(tasks, params);
        if (view.rows.length > 0) {
          return (
            <>
              <TasksTable
                tasks={view.rows}
                now={new Date()}
                selfId={selfId}
                showAssignee={!mine}
                sorting={params}
                onSort={onSort}
                dealLink={dealLink}
                actions={actions}
              />
              <ClientsPagination
                meta={{
                  page: params.page,
                  limit: params.limit,
                  total: view.total,
                  pages: view.pages,
                }}
                page={params.page}
                onPage={onPage}
              />
            </>
          );
        }
        if (view.total > 0) {
          return (
            <Message
              action={
                <Button variant="outline" size="sm" onClick={() => onPage(view.pages)}>
                  Go to the last page
                </Button>
              }
            >
              This page does not exist.
            </Message>
          );
        }
        if (view.all === 0) {
          return <Message>{mine ? 'You have no tasks yet.' : 'There are no tasks yet.'}</Message>;
        }
        if (hasFilters(params)) {
          return (
            <Message
              action={
                <Button variant="outline" size="sm" onClick={onClear}>
                  Clear filters
                </Button>
              }
            >
              No tasks match your search or filters.
            </Message>
          );
        }
        return (
          <Message
            action={
              <Button variant="outline" size="sm" onClick={onAllStatuses}>
                Show all statuses
              </Button>
            }
          >
            {mine ? 'You have no open tasks.' : 'There are no open tasks.'}
          </Message>
        );
      }}
    </ListCard>
  );
}
