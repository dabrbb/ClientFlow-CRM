import type { TaskStatus } from '@/lib/api/endpoints/tasks';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<TaskStatus, string> = {
  TODO: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  IN_PROGRESS: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  DONE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

// A status this app does not know yet is shown as it came, in a neutral colour.
export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        STATUS_STYLES[status] ?? STATUS_STYLES.CANCELLED,
      )}
    >
      {TASK_STATUS_LABELS[status] ?? status}
    </span>
  );
}
