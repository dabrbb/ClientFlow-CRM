import { useEffect, useRef, useState } from 'react';
import type { TaskEditing } from '@/features/tasks/EditTaskDialog';
import { openButtonId } from '@/features/tasks/task-dom';
import {
  REASSIGN_FIRST,
  statusNotice,
  type HiddenNote,
  type TaskNotice,
} from '@/features/tasks/task-notice';
import { updateTask } from '@/features/tasks/task-update';
import { tasksApi, type Task, type TaskStatus } from '@/lib/api/endpoints/tasks';
import { useApiAction } from '@/lib/use-api-action';

// Everything a list of tasks needs to change them: the status menu, the task's dialog and the one
// message about the last write. Shared by the Tasks page and the tasks of a deal.
export function useTaskWrites({
  reload,
  hidden,
  noticeId,
}: {
  /** Load the list again; called once after every write. */
  reload: () => void;
  /** Whether the list on screen hides a task after the write. */
  hidden: HiddenNote;
  /** The id of the message, which takes the focus. */
  noticeId: string;
}) {
  const [notice, setNotice] = useState<(TaskNotice & { key: number }) | null>(null);
  // The dialog keeps its last task while it closes, so "open" is apart from "what".
  const [editing, setEditing] = useState<TaskEditing | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const saved = useRef(false);
  const statusChange = useApiAction(({ id, status }: { id: number; status: TaskStatus }) =>
    updateTask(tasksApi, id, { status }),
  );

  // The filters may change while a request runs; its answer is about the list on screen then.
  const latest = useRef({ reload, hidden });
  useEffect(() => {
    latest.current = { reload, hidden };
  });

  const focusNotice = () => document.getElementById(noticeId);
  const onSettled = (next: TaskNotice) => {
    setNotice((previous) => ({ ...next, key: (previous?.key ?? 0) + 1 }));
    latest.current.reload();
  };
  const openEditor = (next: Omit<TaskEditing, 'key'>) => {
    saved.current = false;
    setEditing((previous) => ({ ...next, key: (previous?.key ?? 0) + 1 }));
    setEditorOpen(true);
  };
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
    onSettled(statusNotice(result, task, status, latest.current.hidden));
  };

  return {
    /** For ActionNotice; a new `key` announces it again (React takes a key only on its own). */
    notice: notice && {
      key: notice.key,
      props: {
        id: noticeId,
        tone: notice.tone,
        message: notice.message,
        onDismiss: () => setNotice(null),
      },
    },
    /** For the rows (see TaskActions). */
    actions: {
      savingId: statusChange.arg?.id ?? null,
      onStatus: (task: Task, status: TaskStatus) => void onStatus(task, status),
      onOpen: (task: Task) => openEditor({ task }),
    },
    /** For CreateTaskDialog. */
    creator: { hidden, onSettled, focusAfterSettled: focusNotice },
    /** For EditTaskDialog. */
    editor: {
      editing,
      open: editorOpen,
      hidden,
      onClose: () => setEditorOpen(false),
      onSettled: (next: TaskNotice) => {
        saved.current = true;
        onSettled(next);
      },
      focusAfterClose: () =>
        (saved.current ? focusNotice() : null) ??
        (editing && document.getElementById(openButtonId(editing.task.id))),
    },
  };
}
