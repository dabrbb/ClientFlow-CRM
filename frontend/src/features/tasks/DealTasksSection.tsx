import { useState } from 'react';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { CreateTaskDialog } from '@/features/tasks/CreateTaskDialog';
import { closedNote } from '@/features/tasks/deal-tasks';
import { DealTasksCard } from '@/features/tasks/DealTasksCard';
import { EditTaskDialog } from '@/features/tasks/EditTaskDialog';
import { useTaskWrites } from '@/features/tasks/use-task-writes';
import type { Deal } from '@/lib/api/endpoints/deals';
import { tasksApi } from '@/lib/api/endpoints/tasks';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiResource } from '@/lib/use-api-resource';

// The tasks of one deal. The API has no filter by deal, so every visible task is loaded and cut
// down here. Mounted by the page only once the deal has loaded.
export function DealTasksSection({
  deal,
  onDirtyChange,
}: {
  deal: Deal;
  /** Whether a task is being edited with unsaved changes; the page asks before leaving. */
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { user } = useAuth();
  const resource = useApiResource((signal) => tasksApi.list({ mine: false }, signal), deal.id);
  const [showClosed, setShowClosed] = useState(false);
  const writes = useTaskWrites({
    reload: resource.reload,
    hidden: closedNote(showClosed),
    noticeId: 'deal-tasks-notice',
  });

  return (
    <>
      <DealTasksCard
        resource={resource}
        dealId={deal.id}
        selfId={user?.id ?? null}
        showClosed={showClosed}
        onShowClosed={setShowClosed}
        actions={writes.actions}
        action={<CreateTaskDialog {...writes.creator} deal={deal} />}
        notice={writes.notice && <ActionNotice key={writes.notice.key} {...writes.notice.props} />}
      />
      <EditTaskDialog {...writes.editor} onDirtyChange={onDirtyChange} />
    </>
  );
}
