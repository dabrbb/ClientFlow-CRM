import { useState } from 'react';
import { AddManagerDialog } from '@/features/clients/AddManagerDialog';
import { ActionNotice } from '@/features/clients/ActionNotice';
import type { AddManagerNotice } from '@/features/clients/add-manager';
import { ClientManagersCard } from '@/features/clients/ClientManagersCard';
import { clientsApi } from '@/lib/api/endpoints/clients';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

const NOTICE_ID = 'managers-notice';

interface SectionNotice {
  tone: 'success' | 'warning' | 'error';
  message: string;
  key: number;
}

// "Assigned managers" of one client with its "Add manager" action. Mounted by the page only once
// the client has loaded, so none of this runs for a client that is missing or not visible. It owns
// the managers list: after an add (or an add whose outcome is unknown) it loads that list again,
// and nothing else on the page is touched.
export function ClientManagersSection({ id }: { id: number }) {
  const { user } = useAuth();
  const managers = useApiResource((signal) => clientsApi.managers(id, signal), id);
  const add = useApiAction((userId: number) => clientsApi.addManager(id, userId));
  const [notice, setNotice] = useState<SectionNotice | null>(null);
  const [count, setCount] = useState(0);

  const onResult = (result: AddManagerNotice) => {
    if (result.outcome !== 'rejected') {
      setCount((value) => value + 1);
      setNotice({ tone: result.tone, message: result.message, key: count + 1 });
    }
    // One request, and never a second POST: the list is read, nothing is re-sent.
    if (result.refresh) managers.reload();
  };

  return (
    <ClientManagersCard
      resource={managers}
      isAdmin={user?.role === 'ADMIN'}
      action={
        // The list is needed to leave out those already assigned, so no button without it.
        managers.data !== null && (
          <AddManagerDialog
            assigned={managers.data}
            pending={add.pending}
            submit={(userId) => add.run(userId)}
            onResult={onResult}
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
  );
}
