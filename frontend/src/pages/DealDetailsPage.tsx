import { ArrowLeft } from 'lucide-react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { UnsavedChangesGuard } from '@/features/clients/UnsavedChangesGuard';
import { parseDealId } from '@/features/deals/deal-id';
import { DealDetailsContent, DealNotFound } from '@/features/deals/DealDetailsContent';
import { EditableDealCard } from '@/features/deals/EditableDealCard';
import type { DealsPageParams } from '@/features/deals/deals-query';
import { DealTasksSection } from '@/features/tasks/DealTasksSection';
import { NotesSection } from '@/features/notes/NotesSection';
import { dealsApi, type Deal } from '@/lib/api/endpoints/deals';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/deals/$dealId');

// Goes back to the list exactly as it was left: the link opening this page carries the list's
// search, filters, sort and page in its own search string, and they are handed back here.
function BackLink({ list }: { list: DealsPageParams }) {
  return (
    <Link
      to="/deals"
      search={list}
      className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Back to deals
    </Link>
  );
}

// One question for everything unsaved on the page: with a guard of its own in each form, leaving
// would ask twice.
function unsavedText(dirty: { deal: boolean; task: boolean; note: boolean }): string {
  const what = [
    dirty.deal && 'unsaved changes to this deal',
    dirty.task && 'unsaved changes to a task',
    dirty.note && 'an unsaved note',
  ].filter(Boolean);
  const onlyNote = dirty.note && what.length === 1;
  return `You have ${what.join(' and ')}. If you leave now, ${onlyNote ? 'it' : 'they'} will be lost.`;
}

function DealDetailsLoader({ id, list }: { id: number; list: DealsPageParams }) {
  const resource = useApiResource((signal) => dealsApi.get(id, signal), id);
  // The deal as the API last returned it (a save, or the read after an unknown outcome): shown
  // instead of the first load, with no second request. The loader is keyed by id, so it never
  // carries over to another deal.
  const [baseline, setBaseline] = useState<Deal | null>(null);
  const [dealDirty, setDealDirty] = useState(false);
  const [taskDirty, setTaskDirty] = useState(false);
  const [noteDirty, setNoteDirty] = useState(false);
  const shown = { ...resource, data: baseline ?? resource.data };
  const clientLink = (client: Deal['client'], children: ReactNode) => (
    <Link
      to="/clients/$clientId"
      params={{ clientId: String(client.id) }}
      className="rounded-sm font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {children}
    </Link>
  );
  return (
    <>
      <UnsavedChangesGuard
        when={dealDirty || taskDirty || noteDirty}
        description={unsavedText({ deal: dealDirty, task: taskDirty, note: noteDirty })}
      />
      <DealDetailsContent
        resource={shown}
        back={<BackLink list={list} />}
        clientLink={clientLink}
        renderCard={(deal) => (
          <div className="grid gap-4">
            <EditableDealCard
              deal={deal}
              onBaseline={setBaseline}
              onDirtyChange={setDealDirty}
              clientLink={clientLink}
            />
            <DealTasksSection deal={deal} onDirtyChange={setTaskDirty} />
            <NotesSection dealId={deal.id} onDirtyChange={setNoteDirty} />
          </div>
        )}
      />
    </>
  );
}

export function DealDetailsPage() {
  const { dealId } = route.useParams();
  const list = route.useSearch();
  const id = parseDealId(dealId);

  return (
    <div className="grid gap-4">
      <BackLink list={list} />
      {id === null ? (
        // Not a possible deal id: no request is made.
        <DealNotFound back={<BackLink list={list} />} />
      ) : (
        // Keyed by id: moving from one deal to another starts clean instead of showing the old card.
        <DealDetailsLoader key={id} id={id} list={list} />
      )}
    </div>
  );
}
