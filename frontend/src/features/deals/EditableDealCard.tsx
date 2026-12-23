import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { DealCard } from '@/features/deals/DealDetailsContent';
import { EditDealPanel } from '@/features/deals/EditDealPanel';
import { STAGE_LABELS } from '@/lib/labels';
import { dealsApi, type Deal, type UpdateDealBody } from '@/lib/api/endpoints/deals';
import { useApiAction } from '@/lib/use-api-action';

// A deal's card with an Edit button. The same for an admin and a manager, and for an open or a
// closed deal: the API decides who may change which deal (anyone else gets 404) and its answer is
// shown if the change is refused. The client and the stage are shown but never edited here.
export function EditableDealCard({
  deal,
  onBaseline,
  clientLink,
}: {
  deal: Deal;
  /** The deal as the API returned it (after a save, or after a re-read); the page shows it from then on. */
  onBaseline: (deal: Deal) => void;
  clientLink?: (client: Deal['client'], children: ReactNode) => ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const update = useApiAction((body: UpdateDealBody) => dealsApi.update(deal.id, body));
  const reread = useApiAction<void, Awaited<ReturnType<typeof dealsApi.get>>>(() =>
    dealsApi.get(deal.id),
  );

  // Leaving the form puts focus back on Edit, where editing began. The "Changes saved." notice also
  // takes focus when it mounts (and, in development, a second time when React repeats its effects),
  // so the button takes it after that, on the next tick.
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    if (refocus === 0) return;
    const timer = setTimeout(() => editButton.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [refocus]);

  const leaveEditing = () => {
    setEditing(false);
    setRefocus((count) => count + 1);
  };

  if (editing) {
    return (
      <Card>
        <CardContent className="grid gap-4">
          <div className="grid gap-1">
            <h2 className="text-lg font-semibold">Edit deal</h2>
            <p className="text-sm text-muted-foreground">
              The client ({deal.client.name}) and the stage ({STAGE_LABELS[deal.stage]}) are not
              changed here.
            </p>
          </div>
          <EditDealPanel
            deal={deal}
            pending={update.pending}
            submit={(body) => update.run(body)}
            recheck={async () => {
              const outcome = await reread.run();
              if (outcome?.ok) onBaseline(outcome.data);
              return outcome;
            }}
            onSaved={(next) => {
              leaveEditing();
              setSaved((count) => (count ?? 0) + 1);
              onBaseline(next);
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
      <DealCard
        deal={deal}
        clientLink={clientLink}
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
