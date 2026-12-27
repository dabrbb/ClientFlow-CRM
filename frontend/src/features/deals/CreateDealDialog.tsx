import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { DealForm } from '@/features/deals/DealForm';
import {
  FIELD_IDS,
  firstErrorField,
  shownErrors,
  type CreateField,
  type TouchedFields,
} from '@/features/deals/create-deal-form-state';
import type { CreateResult } from '@/features/deals/create-deal-result';
import { pickerKey, pickerQuery, type PickedClient } from '@/features/deals/deal-client-picker';
import {
  EMPTY_DEAL_FORM,
  fieldErrorsFromApi,
  toCreateBody,
  validateCreateDeal,
  type DealFormErrors,
  type DealFormValues,
} from '@/features/deals/deal-form';
import { createDealNotice } from '@/features/deals/deal-notice';
import type { ActionOutcome } from '@/lib/action-runner';
import { clientsApi } from '@/lib/api/endpoints/clients';
import { dealsApi, type Deal, type DealStage } from '@/lib/api/endpoints/deals';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

interface Draft {
  values: DealFormValues;
  stage: DealStage;
  clientId: number | null;
}

// The "New deal" button and its dialog. The request lives here, outside the form, so the dialog can
// refuse to close while it is in flight. The form inside is mounted only while the dialog is open,
// so closing it clears everything and opening it loads the clients again.
//
// A refused request (400, 403, 404) is shown in the dialog. A created deal, and an answer that does
// not say whether it was created (network, timeout, 5xx), end the dialog and go to `onSettled`: the
// page shows the message and loads the list once.
//
// With `client` the deal is for that client: there is no chooser and the clients are not loaded.
export function CreateDealDialog({
  client,
  isAdmin = false,
  poolLink,
  onSettled,
  focusAfterSettled,
}: {
  client?: PickedClient;
  /** The words for a person with no clients to choose from. */
  isAdmin?: boolean;
  /** The link to the client pool, for a manager who has no clients. */
  poolLink?: ReactNode;
  onSettled?: (result: CreateResult) => void;
  /** Where focus goes when the dialog has closed after `onSettled` (default: back to the button). */
  focusAfterSettled?: () => HTMLElement | null;
}) {
  const [open, setOpen] = useState(false);
  const settled = useRef(false);
  const create = useApiAction((draft: Draft) =>
    dealsApi.create(
      toCreateBody({ values: draft.values, stage: draft.stage, clientId: draft.clientId }),
    ),
  );

  const guarded = (event: Event) => {
    if (create.pending) event.preventDefault();
  };

  const panel: PanelProps = {
    pending: create.pending,
    submit: (draft) => create.run(draft),
    onClose: () => setOpen(false),
    onSettled: (result) => {
      settled.current = true;
      onSettled?.(result);
    },
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // No way out while the request is in flight: its answer would be lost.
        if (!next && create.pending) return;
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden="true" />
          New deal
        </Button>
      </DialogTrigger>
      <DialogContent
        onEscapeKeyDown={guarded}
        onPointerDownOutside={guarded}
        onInteractOutside={guarded}
        onCloseAutoFocus={(event) => {
          // Radix would put focus back on the button; after a result the page's message needs it.
          const target = settled.current ? focusAfterSettled?.() : null;
          settled.current = false;
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>New deal</DialogTitle>
          <DialogDescription>
            {client
              ? 'The deal will belong to this client.'
              : 'A deal belongs to one client. Choose the client, then fill in the deal.'}
          </DialogDescription>
        </DialogHeader>
        {client ? (
          <CreateDealPanel {...panel} client={client} />
        ) : (
          <ChooseClientPanel {...panel} isAdmin={isAdmin} poolLink={poolLink} />
        )}
      </DialogContent>
    </Dialog>
  );
}

type TextField = 'title' | 'value' | 'expectedCloseDate';

interface PanelProps {
  pending: boolean;
  submit: (draft: Draft) => Promise<ActionOutcome<Deal> | null>;
  onClose: () => void;
  onSettled: (result: CreateResult) => void;
}

interface ClientChooser {
  picker: NonNullable<ComponentProps<typeof DealForm>['picker']>;
  /** Nobody to make a deal for: the chooser says so, and sending stays off. */
  noClients: boolean;
  /** The API no longer knows the chosen client. */
  onMissing: () => void;
}

// The form with a client chooser: it owns the choice and the loading of the clients.
function ChooseClientPanel({
  isAdmin,
  poolLink,
  ...panel
}: PanelProps & { isAdmin: boolean; poolLink: ReactNode }) {
  const [selected, setSelected] = useState<PickedClient | null>(null);
  const [search, setSearch] = useState('');

  // Each search is its own load: a new key cancels the old one, and a late answer to it is dropped.
  const clients = useApiResource(
    (signal) => clientsApi.list(pickerQuery(search), signal),
    pickerKey(search),
  );

  return (
    <CreateDealPanel
      {...panel}
      client={selected}
      chooser={{
        picker: {
          clients,
          search,
          selected,
          isAdmin,
          poolLink,
          onSearch: setSearch,
          onSelect: setSelected,
        },
        noClients: clients.data !== null && clients.data.meta.total === 0 && search.trim() === '',
        onMissing: () => {
          // Forget the choice and read the list again.
          setSelected(null);
          clients.reload();
        },
      }}
    />
  );
}

function CreateDealPanel({
  client,
  chooser,
  pending,
  submit,
  onClose,
  onSettled,
}: PanelProps & {
  /** Who the deal is for; null until one is chosen. */
  client: PickedClient | null;
  /** Left out, the client is fixed. */
  chooser?: ClientChooser;
}) {
  const [values, setValues] = useState<DealFormValues>(EMPTY_DEAL_FORM);
  const [stage, setStage] = useState<DealStage>('NEW');
  const [touched, setTouched] = useState<TouchedFields>({});
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<DealFormErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeKey, setNoticeKey] = useState(0);
  const inputs = useRef<Partial<Record<TextField, HTMLInputElement | null>>>({});

  const input = { values, stage, clientId: client?.id ?? null };
  const errors = shownErrors({ input, touched, submitted, server });

  const focusField = (field: CreateField) => {
    // The inputs are disabled while a request runs; wait for the re-enabled ones.
    requestAnimationFrame(() => {
      const target =
        field === 'clientId' || field === 'stage'
          ? document.getElementById(FIELD_IDS[field])
          : (inputs.current[field] ?? document.getElementById(FIELD_IDS[field]));
      target?.focus();
    });
  };

  const showNotice = (message: string) => {
    setNotice(message);
    setNoticeKey((key) => key + 1);
  };

  const clearServer = (field: CreateField) =>
    setServer((current) => {
      if (current[field] === undefined) return current;
      const rest = { ...current };
      delete rest[field];
      return rest;
    });

  const onSubmit = async () => {
    if (pending) return;
    setSubmitted(true);

    const first = firstErrorField(validateCreateDeal(input));
    if (first) {
      focusField(first);
      return;
    }

    // `null`: another submit is already running (a double click or a double Enter).
    const outcome = await submit(input);
    if (outcome === null) return;

    const result = createDealNotice(outcome, values.title, chooser === undefined);
    if (result.outcome === 'done' || result.outcome === 'unknown') {
      onClose();
      onSettled({ notice: result, deal: outcome.ok ? outcome.data : null });
      return;
    }

    if (result.outcome === 'missing') {
      chooser?.onMissing();
      showNotice(result.message);
      return;
    }

    if (outcome.ok) return;
    const fromApi = fieldErrorsFromApi(outcome.error);
    setServer(fromApi.fields);
    const field = firstErrorField(fromApi.fields);
    if (field) {
      setNotice(null);
      focusField(field);
    } else {
      showNotice(fromApi.general.length > 0 ? fromApi.general.join(' ') : result.message);
    }
  };

  return (
    <DealForm
      values={values}
      stage={stage}
      errors={errors}
      pending={pending}
      blocked={chooser?.noClients ?? false}
      notice={notice}
      noticeKey={noticeKey}
      fixedClient={client?.name}
      picker={
        chooser
          ? {
              ...chooser.picker,
              onSelect: (next) => {
                chooser.picker.onSelect(next);
                setNotice(null);
                clearServer('clientId');
              },
            }
          : null
      }
      fieldRef={(field) => (element) => {
        inputs.current[field] = element;
      }}
      onChange={(field, value) => {
        setValues((current) => ({ ...current, [field]: value }));
        // What the API said about a field is no longer true once the field changes.
        clearServer(field);
      }}
      onStage={(next) => {
        setStage(next);
        clearServer('stage');
      }}
      onBlur={(field) => setTouched((current) => ({ ...current, [field]: true }))}
      onSubmit={() => void onSubmit()}
      onCancel={() => {
        if (!pending) onClose();
      }}
      onDismissNotice={() => setNotice(null)}
    />
  );
}
