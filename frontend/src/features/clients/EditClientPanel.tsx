import { useEffect, useRef, useState } from 'react';
import { ClientForm } from '@/features/clients/ClientForm';
import {
  changedFields,
  hasChanges,
  toUpdateBody,
  validateEditForm,
  valuesFromClient,
} from '@/features/clients/client-edit';
import {
  fieldErrorsFromApi,
  type ClientFormErrors,
  type ClientFormField,
  type ClientFormValues,
} from '@/features/clients/client-form';
import { ClientStatusField } from '@/features/clients/ClientStatusField';
import { ConfirmDiscardDialog } from '@/features/clients/ConfirmDiscardDialog';
import {
  firstErrorField,
  shownErrors,
  type TouchedFields,
} from '@/features/clients/create-client-form-state';
import { UnsavedChangesGuard } from '@/features/clients/UnsavedChangesGuard';
import { updateClientNotice } from '@/features/clients/update-client-notice';
import type { ActionOutcome } from '@/lib/action-runner';
import type { Client, ClientStatus, UpdateClientBody } from '@/lib/api/endpoints/clients';

const IDS: Record<ClientFormField, string> = {
  name: 'edit-client-name',
  email: 'edit-client-email',
  phone: 'edit-client-phone',
};

const HINTS: Partial<Record<ClientFormField, string>> = {
  email: 'Optional. Clear the field to remove the email.',
  phone: 'Optional, 5 to 30 characters. Clear the field to remove the phone.',
};

// The edit form of one client, with its state. It is mounted only while editing, so leaving edit
// mode throws the typed values away. Nothing is sent unless a field really changed, and only the
// changed fields are sent. A failed save keeps everything the user typed.
export function EditClientPanel({
  client,
  pending,
  submit,
  onSaved,
  onCancel,
}: {
  client: Client;
  pending: boolean;
  submit: (body: UpdateClientBody) => Promise<ActionOutcome<Client> | null>;
  onSaved: (client: Client) => void;
  /** Leave edit mode (the panel has already asked about unsaved changes). */
  onCancel: () => void;
}) {
  const [values, setValues] = useState<ClientFormValues>(() => valuesFromClient(client));
  const [status, setStatus] = useState<ClientStatus>(client.status);
  const [touched, setTouched] = useState<TouchedFields>({});
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<ClientFormErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeKey, setNoticeKey] = useState(0);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const inputs = useRef<Partial<Record<ClientFormField, HTMLInputElement | null>>>({});

  const changed = changedFields(client, values);
  const dirty = hasChanges(client, values, status);
  const errors = shownErrors({ values, touched, submitted, server, only: changed });

  // Starts on the name, the field most often corrected.
  useEffect(() => {
    inputs.current.name?.focus();
  }, []);

  const focusField = (field: ClientFormField) => {
    requestAnimationFrame(() => {
      (inputs.current[field] ?? document.getElementById(IDS[field]))?.focus();
    });
  };

  const showNotice = (message: string) => {
    setNotice(message);
    setNoticeKey((key) => key + 1);
  };

  const onSubmit = async () => {
    if (pending || !dirty) return;
    setSubmitted(true);

    const first = firstErrorField(validateEditForm(client, values));
    if (first) {
      focusField(first);
      return;
    }

    // `null`: another save is already running (a double click or a double Enter).
    const outcome = await submit(toUpdateBody(client, values, status));
    if (outcome === null) return;

    const result = updateClientNotice(outcome);
    if (outcome.ok) {
      onSaved(outcome.data);
      return;
    }

    const fromApi = fieldErrorsFromApi(outcome.error);
    setServer(fromApi.fields);
    const field = firstErrorField(fromApi.fields);
    // What the API said about no particular field is always shown; the generic line only when it
    // said nothing else (no field named and no general text).
    if (fromApi.general.length > 0) showNotice(fromApi.general.join(' '));
    else if (field) setNotice(null);
    else showNotice(result.message);
    if (field) focusField(field);
  };

  const cancel = () => {
    if (pending) return;
    if (dirty) setConfirmCancel(true);
    else onCancel();
  };

  return (
    <>
      <UnsavedChangesGuard when={dirty} />
      <ClientForm
        ids={IDS}
        hints={HINTS}
        submitLabel="Save changes"
        pendingLabel="Saving…"
        submitDisabled={!dirty}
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
        onCancel={cancel}
        onDismissNotice={() => setNotice(null)}
      >
        <ClientStatusField value={status} disabled={pending} onChange={setStatus} />
      </ClientForm>
      <ConfirmDiscardDialog
        open={confirmCancel}
        title="Discard your changes?"
        description="The changes you made to this client have not been saved."
        keepLabel="Keep editing"
        discardLabel="Discard changes"
        onKeep={() => setConfirmCancel(false)}
        onDiscard={() => {
          setConfirmCancel(false);
          onCancel();
        }}
      />
    </>
  );
}
