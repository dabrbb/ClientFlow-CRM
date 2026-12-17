import { useRef, useState } from 'react';
import { AddManagerDialog } from '@/features/clients/AddManagerDialog';
import { ActionNotice } from '@/features/clients/ActionNotice';
import type { AddManagerNotice } from '@/features/clients/add-manager';
import { ClientManagersCard } from '@/features/clients/ClientManagersCard';
import { RemoveManagerDialog } from '@/features/clients/RemoveManagerDialog';
import {
  confirmCopy,
  losesAccess,
  removeButtonId,
  removeManagerNotice,
} from '@/features/clients/remove-manager';
import { clientsApi, type ClientManager } from '@/lib/api/endpoints/clients';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

const NOTICE_ID = 'managers-notice';

interface SectionNotice {
  tone: 'success' | 'warning' | 'error';
  message: string;
  key: number;
}

// "Assigned managers" of one client with its "Add manager" and "Remove" actions. Mounted by the
// page only once the client has loaded, so none of this runs for a client that is missing or not
// visible. It owns the managers list: after an add or a removal (or one whose outcome is unknown)
// it loads that list again, and nothing else on the page is touched.
//
// `onAccessLost`: a manager took themselves off the client and can no longer open it. The page
// replaces itself then; the list is not loaded again, because that request could only fail.
export function ClientManagersSection({
  id,
  onAccessLost,
}: {
  id: number;
  onAccessLost: () => void;
}) {
  const { user } = useAuth();
  const managers = useApiResource((signal) => clientsApi.managers(id, signal), id);
  const add = useApiAction((userId: number) => clientsApi.addManager(id, userId));
  const remove = useApiAction((userId: number) => clientsApi.removeManager(id, userId));
  const [notice, setNotice] = useState<SectionNotice | null>(null);
  const [count, setCount] = useState(0);
  const [target, setTarget] = useState<ClientManager | null>(null);
  const [refusal, setRefusal] = useState<{ message: string; key: number } | null>(null);
  const settled = useRef(false);
  const lastTarget = useRef<number | null>(null);

  const show = (next: Omit<SectionNotice, 'key'>) => {
    setCount((value) => value + 1);
    setNotice({ ...next, key: count + 1 });
  };

  const onAdded = (result: AddManagerNotice) => {
    if (result.outcome !== 'rejected') show(result);
    // One request, and never a second POST: the list is read, nothing is re-sent.
    if (result.refresh) managers.reload();
  };

  const confirmRemoval = async () => {
    if (!target || remove.pending) return;
    const person = target;
    const self = person.id === user?.id;
    // `null`: another request is already running (a double click or a double Enter).
    const outcome = await remove.run(person.id);
    if (outcome === null) return;

    const result = removeManagerNotice(outcome, person.name, self);
    if (result.outcome === 'rejected') {
      setRefusal({ message: result.message, key: (refusal?.key ?? 0) + 1 });
      return;
    }
    lastTarget.current = person.id;
    settled.current = true;
    setTarget(null);
    setRefusal(null);
    if (result.outcome === 'removed' && losesAccess(user?.role, self)) {
      onAccessLost();
      return;
    }
    show(result);
    // One request, and never a second DELETE.
    if (result.refresh) managers.reload();
  };

  const assigned = managers.data;
  const copy =
    target && assigned
      ? confirmCopy({
          name: target.name,
          self: target.id === user?.id,
          role: user?.role,
          last: assigned.length === 1,
        })
      : { title: 'Remove manager?', description: '' };

  return (
    <>
      <ClientManagersCard
        resource={managers}
        isAdmin={user?.role === 'ADMIN'}
        removal={{
          selfId: user?.id ?? null,
          disabled: remove.pending || add.pending || managers.status === 'loading',
          onRemove: (manager) => {
            setRefusal(null);
            setTarget(manager);
          },
        }}
        action={
          // The list is needed to leave out those already assigned, so no button without it.
          assigned !== null && (
            <AddManagerDialog
              assigned={assigned}
              pending={add.pending || remove.pending}
              submit={(userId) => add.run(userId)}
              onResult={onAdded}
              focusAfterSettled={() => document.getElementById(NOTICE_ID)}
            />
          )
        }
        notice={
          notice && (
            <ActionNotice
              key={notice.key}
              id={NOTICE_ID}
              tone={notice.tone}
              message={notice.message}
              onDismiss={() => setNotice(null)}
            />
          )
        }
      />
      <RemoveManagerDialog
        open={target !== null}
        copy={copy}
        pending={remove.pending}
        notice={refusal?.message ?? null}
        noticeKey={refusal?.key ?? 0}
        onKeep={() => {
          lastTarget.current = target?.id ?? null;
          settled.current = false;
          setTarget(null);
          setRefusal(null);
        }}
        onRemove={() => void confirmRemoval()}
        onDismissNotice={() => setRefusal(null)}
        focusAfterClose={() => {
          // After a result the message needs the focus; after "Keep" the row's own button gets it back.
          const wanted = settled.current
            ? document.getElementById(NOTICE_ID)
            : lastTarget.current !== null
              ? document.getElementById(removeButtonId(lastTarget.current))
              : null;
          settled.current = false;
          return wanted;
        }}
      />
    </>
  );
}
