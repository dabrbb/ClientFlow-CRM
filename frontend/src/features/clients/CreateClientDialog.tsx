import { useRef, useState } from 'react';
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
import { ClientForm } from '@/features/clients/ClientForm';
import {
  EMPTY_CLIENT_FORM,
  fieldErrorsFromApi,
  toCreateBody,
  validateClientForm,
  type ClientFormErrors,
  type ClientFormField,
  type ClientFormValues,
} from '@/features/clients/client-form';
import {
  FIELD_IDS,
  firstErrorField,
  shownErrors,
  type TouchedFields,
} from '@/features/clients/create-client-form-state';
import {
  createClientNotice,
  type CreateClientNotice,
} from '@/features/clients/create-client-notice';
import { clientsApi, type Client } from '@/lib/api/endpoints/clients';
import type { ActionOutcome } from '@/lib/action-runner';
import { useApiAction } from '@/lib/use-api-action';

// The "New client" button and its dialog (admins only: the caller decides who sees it). The
// request lives here, outside the form, so the dialog can refuse to close while it is in flight.
// The form inside is mounted only while the dialog is open, so closing it clears everything.
//
// A refused request (400, 403) is shown in the form. A created client, and an answer that does not
// say whether it was created (network, timeout, 5xx), end the dialog and go to `onSettled`: the
// page shows the message and reloads the pool.
export function CreateClientDialog({
  onSettled,
  focusAfterSettled,
}: {
  onSettled?: (notice: CreateClientNotice) => void;
  /** Where focus goes when the dialog has closed after `onSettled` (default: back to the button). */
  focusAfterSettled?: () => HTMLElement | null;
}) {
  const [open, setOpen] = useState(false);
  const settled = useRef(false);
  const create = useApiAction((values: ClientFormValues) =>
    clientsApi.create(toCreateBody(values)),
  );

  const guarded = (event: Event) => {
    if (create.pending) event.preventDefault();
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
          New client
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
          <DialogTitle>New client</DialogTitle>
          <DialogDescription>
            The client goes to the pool, where a manager can take it.
          </DialogDescription>
        </DialogHeader>
        <CreateClientPanel
          pending={create.pending}
          submit={(values) => create.run(values)}
          onClose={() => setOpen(false)}
          onSettled={(notice) => {
            settled.current = true;
            onSettled?.(notice);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function CreateClientPanel({
  pending,
  submit,
  onClose,
  onSettled,
}: {
  pending: boolean;
  submit: (values: ClientFormValues) => Promise<ActionOutcome<Client> | null>;
  onClose: () => void;
  onSettled?: (notice: CreateClientNotice) => void;
}) {
  const [values, setValues] = useState<ClientFormValues>(EMPTY_CLIENT_FORM);
  const [touched, setTouched] = useState<TouchedFields>({});
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<ClientFormErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeKey, setNoticeKey] = useState(0);
  const inputs = useRef<Partial<Record<ClientFormField, HTMLInputElement | null>>>({});

  const errors = shownErrors({ values, touched, submitted, server });

  const focusField = (field: ClientFormField) => {
    // The inputs are disabled while a request runs; wait for the re-enabled ones.
    requestAnimationFrame(() => {
      (inputs.current[field] ?? document.getElementById(FIELD_IDS[field]))?.focus();
    });
  };

  const showNotice = (message: string) => {
    setNotice(message);
    setNoticeKey((key) => key + 1);
  };

  const onSubmit = async () => {
    if (pending) return;
    setSubmitted(true);

    const problems = validateClientForm(values);
    const first = firstErrorField(problems);
    if (first) {
      focusField(first);
      return;
    }

    // `null`: another submit is already running (a double click or a double Enter).
    const outcome = await submit(values);
    if (outcome === null) return;

    const result = createClientNotice(outcome, values.name);
    if (result.outcome !== 'rejected') {
      onClose();
      onSettled?.(result);
      return;
    }

    if (outcome.ok) return;
    const fromApi = fieldErrorsFromApi(outcome.error);
    setServer(fromApi.fields);
    const message = fromApi.general.length > 0 ? fromApi.general.join(' ') : result.message;
    const field = firstErrorField(fromApi.fields);
    if (field) {
      setNotice(null);
      focusField(field);
    } else {
      showNotice(message);
    }
  };

  return (
    <ClientForm
      values={values}
      errors={errors}
      pending={pending}
      notice={notice}
      noticeKey={noticeKey}
      fieldRef={(field) => (element) => {
        inputs.current[field] = element;
      }}
      onChange={(field, value) => {
        setValues((current) => ({ ...current, [field]: value }));
        // What the API said about a field is no longer true once the field changes.
        setServer((current) => {
          if (current[field] === undefined) return current;
          const rest = { ...current };
          delete rest[field];
          return rest;
        });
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
