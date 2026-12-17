import { useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ArchiveClientAction } from '@/features/clients/ArchiveClientAction';
import type { ArchiveResult } from '@/features/clients/archive-client';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { ClientCard } from '@/features/clients/ClientDetailsContent';
import { EditClientPanel } from '@/features/clients/EditClientPanel';
import { clientsApi, type Client, type UpdateClientBody } from '@/lib/api/endpoints/clients';
import { useApiAction } from '@/lib/use-api-action';

// A client's card with an Edit button. The same for an admin and a manager: the API decides who
// may change which client (an assigned manager or an admin; anyone else gets 404), and its answer
// is shown if the change is refused. Status is shown but never edited here.
export function EditableClientCard({
  client,
  onSaved,
  archive,
}: {
  client: Client;
  /** The client as the API returned it after a save; the page shows it from then on. */
  onSaved: (client: Client) => void;
  /**
   * Gives the card an Archive button (administrators only; the API refuses anyone else). Called
   * with `archived` or `gone` when the page has to be replaced; the other results stay on the card.
   */
  archive?: { onDone: (result: Extract<ArchiveResult, { kind: 'archived' | 'gone' }>) => void };
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  // What an archive request whose outcome stayed uncertain left to say; shown above the card.
  const [archiveNote, setArchiveNote] = useState<{
    message: string;
    link: boolean;
    key: number;
  } | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const update = useApiAction((body: UpdateClientBody) => clientsApi.update(client.id, body));

  const leaveEditing = () => {
    setEditing(false);
    // The form is gone: put focus back where editing began.
    requestAnimationFrame(() => editButton.current?.focus());
  };

  const onArchiveResult = (result: ArchiveResult) => {
    if (result.kind === 'archived' || result.kind === 'gone') {
      archive?.onDone(result);
      return;
    }
    setSaved(null);
    setArchiveNote((previous) => ({
      message: result.message,
      link: result.kind === 'unverified',
      key: (previous?.key ?? 0) + 1,
    }));
    // The read found the client still active: show what it returned, not the older card.
    if (result.kind === 'active') onSaved(result.client);
  };

  if (editing) {
    return (
      <Card>
        <CardContent className="grid gap-4">
          <h2 className="text-lg font-semibold">Edit client</h2>
          <EditClientPanel
            client={client}
            pending={update.pending}
            submit={(body) => update.run(body)}
            onSaved={(next) => {
              setEditing(false);
              setSaved((count) => (count ?? 0) + 1);
              onSaved(next);
            }}
            onCancel={leaveEditing}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4">
      {saved !== null && (
        <ActionNotice
          key={saved}
          tone="success"
          message="Changes saved."
          onDismiss={() => setSaved(null)}
        />
      )}
      {archiveNote && (
        <ActionNotice
          key={archiveNote.key}
          id="archive-notice"
          tone="warning"
          message={archiveNote.message}
          link={
            archiveNote.link ? (
              <Link to="/clients/archived" className="font-medium underline underline-offset-2">
                View archive
              </Link>
            ) : undefined
          }
          onDismiss={() => setArchiveNote(null)}
        />
      )}
      <ClientCard
        client={client}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              ref={editButton}
              variant="outline"
              size="sm"
              onClick={() => {
                setSaved(null);
                setArchiveNote(null);
                setEditing(true);
              }}
            >
              <Pencil aria-hidden="true" />
              Edit
            </Button>
            {archive && <ArchiveClientAction client={client} onResult={onArchiveResult} />}
          </div>
        }
      />
    </div>
  );
}
