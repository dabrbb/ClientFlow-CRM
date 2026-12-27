import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/features/dashboard/SectionCard';
import { pickUpcomingTasks } from '@/features/dashboard/compute';
import { isOverdue } from '@/features/tasks/task-rules';
import { formatDueDate } from '@/lib/format';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { RECENT_LIMIT, dashboardApi } from '@/lib/api/endpoints/dashboard';
import { useApiResource } from '@/lib/use-api-resource';

export function MyTasks({ refreshKey }: { refreshKey: number }) {
  const resource = useApiResource((signal) => dashboardApi.getMyTasks(signal), refreshKey);

  return (
    <SectionCard
      title="My tasks"
      description="Your open tasks, soonest due first."
      action={
        <Button asChild variant="outline" size="sm">
          <Link to="/tasks" aria-label="View all my tasks">
            View all
          </Link>
        </Button>
      }
      resource={resource}
      isEmpty={(tasks) => pickUpcomingTasks(tasks, RECENT_LIMIT).openCount === 0}
      empty="You have no open tasks."
    >
      {(tasks) => {
        const { tasks: shown, openCount } = pickUpcomingTasks(tasks, RECENT_LIMIT);
        const now = new Date();
        return (
          <div className="grid gap-3">
            <ul className="grid gap-3">
              {shown.map((task) => (
                <li key={task.id} className="grid gap-0.5 text-sm">
                  <span className="truncate font-medium">{task.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span>{TASK_STATUS_LABELS[task.status]}</span>
                    <span>
                      {task.dueDate ? `Due ${formatDueDate(task.dueDate)}` : 'No due date'}
                    </span>
                    {isOverdue(task, now) && (
                      <span className="font-medium text-destructive">Overdue</span>
                    )}
                    {task.deal && (
                      <span className="truncate">
                        Deal:{' '}
                        <Link
                          to="/deals/$dealId"
                          params={{ dealId: String(task.deal.id) }}
                          className="rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {task.deal.title}
                        </Link>
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {openCount > shown.length && (
              <p className="text-xs text-muted-foreground">
                Showing {shown.length} of {openCount} open tasks.
              </p>
            )}
          </div>
        );
      }}
    </SectionCard>
  );
}
