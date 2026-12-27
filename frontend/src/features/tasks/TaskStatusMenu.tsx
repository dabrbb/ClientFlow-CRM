import { useRef } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { taskStatusValues } from '@/api/schema';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TaskStatusBadge } from '@/features/tasks/TaskStatusBadge';
import type { Task, TaskStatus } from '@/lib/api/endpoints/tasks';
import { TASK_STATUS_LABELS } from '@/lib/labels';

// The status of a row as a menu. No confirmation: every status can be left again.
export function TaskStatusMenu({
  task,
  saving,
  disabled,
  onStatus,
}: {
  task: Task;
  /** This row is being changed. */
  saving: boolean;
  /** Any row is being changed: one change at a time. */
  disabled: boolean;
  onStatus: (status: TaskStatus) => void;
}) {
  // After a choice the page's message takes the focus. The menu gives it back to this button only
  // when its closing animation ends, which can be after a fast answer.
  const chosen = useRef(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-busy={saving}
        aria-label={`Status of ${task.title}: ${TASK_STATUS_LABELS[task.status] ?? task.status}. Change`}
        className="inline-flex items-center gap-1 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      >
        <TaskStatusBadge status={task.status} />
        {saving ? (
          <Loader2 aria-hidden className="size-3.5 animate-spin text-muted-foreground" />
        ) : (
          <ChevronDown aria-hidden className="size-3.5 text-muted-foreground" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-40"
        onCloseAutoFocus={(event) => {
          if (chosen.current) event.preventDefault();
          chosen.current = false;
        }}
      >
        <DropdownMenuRadioGroup
          value={task.status}
          onValueChange={(next) => {
            if (next === task.status) return;
            chosen.current = true;
            onStatus(next as TaskStatus);
          }}
        >
          {taskStatusValues.map((status) => (
            <DropdownMenuRadioItem key={status} value={status}>
              {TASK_STATUS_LABELS[status]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
