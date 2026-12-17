import { useRef, useState } from 'react';
import { Archive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ArchiveClientDialog } from '@/features/clients/ArchiveClientDialog';
import {
  archiveCopy,
  archiveNotice,
  uncertainMessage,
  verifyArchive,
  type ArchiveResult,
} from '@/features/clients/archive-client';
import { clientsApi, type Client } from '@/lib/api/endpoints/clients';
import { useApiAction } from '@/lib/use-api-action';

export const ARCHIVE_BUTTON_ID = 'archive-client-button';

// The "Archive" button of a client's card and its confirmation. Only an administrator is given it
// (the API refuses anyone else with 403 whatever the page shows). The request lives here, outside
// the dialog, so the dialog cannot be closed while it runs.
//
// The result goes to `onResult`; this component never repeats the DELETE. When the answer does not
// say what happened (network, timeout, 5xx) it reads the client once: a 404 means the archive
// happened, a card means it did not, anything else leaves it unknown. The button stays off meanwhile.
export function ArchiveClientAction({
  client,
  onResult,
}: {
  client: Pick<Client, 'id' | 'name'>;
  onResult: (result: ArchiveResult) => void;
}) {
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<{ message: string; key: number } | null>(null);
  const settled = useRef(false);
  const archive = useApiAction((id: number) => clientsApi.archive(id));
  const read = useApiAction((id: number) => clientsApi.get(id));

  const confirm = async () => {
    if (archive.pending) return;
    // `null`: another request is already running (a double click or a double Enter).
    const outcome = await archive.run(client.id);
    if (outcome === null) return;

    const result = archiveNotice(outcome, client.name);
    if (result.outcome === 'rejected') {
      setRefusal({ message: result.message, key: (refusal?.key ?? 0) + 1 });
      return;
    }
    settled.current = true;
    setOpen(false);
    setRefusal(null);

    if (result.outcome === 'archived') return onResult({ kind: 'archived' });
    if (result.outcome === 'gone') return onResult({ kind: 'gone' });

    // Unknown: one read, never a second DELETE.
    const reading = await read.run(client.id);
    if (reading === null) return;
    const check = verifyArchive(reading);
    if (check.kind === 'archived') return onResult({ kind: 'archived' });
    const message = uncertainMessage(check, client.name);
    onResult(
      check.kind === 'active'
        ? { kind: 'active', client: check.client, message }
        : { kind: 'unverified', message },
    );
  };

  const busy = archive.pending || read.pending;
  return (
    <>
      <Button
        id={ARCHIVE_BUTTON_ID}
        variant="outline"
        size="sm"
        disabled={busy}
        aria-busy={busy}
        onClick={() => {
          setRefusal(null);
          settled.current = false;
          setOpen(true);
        }}
      >
        <Archive aria-hidden="true" />
        Archive
      </Button>
      <ArchiveClientDialog
        open={open}
        copy={archiveCopy(client.name)}
        pending={archive.pending}
        notice={refusal?.message ?? null}
        noticeKey={refusal?.key ?? 0}
        onKeep={() => {
          settled.current = false;
          setOpen(false);
          setRefusal(null);
        }}
        onArchive={() => void confirm()}
        onDismissNotice={() => setRefusal(null)}
        focusAfterClose={() =>
          // After a result the page shows its own message (or card) and takes the focus itself; after
          // "Keep" the button gets it back.
          settled.current ? null : document.getElementById(ARCHIVE_BUTTON_ID)
        }
      />
    </>
  );
}
