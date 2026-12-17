import { useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
}: {
  client: Client;
  /** The client as the API returned it after a save; the page shows it from then on. */
  onSaved: (client: Client) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const update = useApiAction((body: UpdateClientBody) => clientsApi.update(client.id, body));

  const leaveEditing = () => {
    setEditing(false);
    // The form is gone: put focus back where editing began.
    requestAnimationFrame(() => editButton.current?.focus());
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
      <ClientCard
        client={client}
        action={
          <Button
            ref={editButton}
            variant="outline"
            size="sm"
            onClick={() => {
              setSaved(null);
              setEditing(true);
            }}
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
        }
      />
    </div>
  );
}
