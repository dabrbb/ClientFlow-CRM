import { useEffect, useRef, useState } from 'react';
import { ConfirmDiscardDialog } from '@/features/clients/ConfirmDiscardDialog';
import { EditDealForm } from '@/features/deals/EditDealForm';
import {
  changedFields,
  fieldErrorsFromApi,
  hasChanges,
  toUpdateBody,
  validateEditForm,
  valuesFromDeal,
  type DealFormErrors,
  type DealFormField,
  type DealFormValues,
} from '@/features/deals/deal-form';
import { updateDealNotice } from '@/features/deals/deal-notice';
import {
  EDIT_FIELD_IDS,
  firstEditErrorField,
  shownEditErrors,
  type TouchedFields,
} from '@/features/deals/edit-deal-form-state';
import { reconcileNotice, type EditNotice } from '@/features/deals/edit-deal-notice';
import type { ActionOutcome } from '@/lib/action-runner';
import type { Deal, UpdateDealBody } from '@/lib/api/endpoints/deals';

// The edit form of one deal, with its state. It is mounted only while editing, so leaving edit
// mode throws the typed values away. Nothing is sent unless a field really changed, and only the
// changed fields are sent. A failed save keeps everything the user typed.
//
// After an answer that does not say whether the change was saved (network, timeout, 5xx) or a
// conflict, the deal is read once (`recheck`): the card behind the form is brought up to date, the
// typed values are left alone, and the form says whether the save went through. The PATCH itself is
// never repeated by this code: only the user sending the form again does that.
export function EditDealPanel({
  deal,
  pending,
  submit,
  recheck,
  onSaved,
  onCancel,
  onDirtyChange,
}: {
  /** The deal as the page knows it now; it changes when the deal has been read again. */
  deal: Deal;
  pending: boolean;
  submit: (body: UpdateDealBody) => Promise<ActionOutcome<Deal> | null>;
  /** One read of the deal; it also hands the answer to the page as the new baseline. */
  recheck: () => Promise<ActionOutcome<Deal> | null>;
  onSaved: (deal: Deal) => void;
  /** Leave edit mode (the panel has already asked about unsaved changes). */
  onCancel: () => void;
  /** Whether leaving the page would lose typed changes; the page asks before that. */
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [values, setValues] = useState<DealFormValues>(() => valuesFromDeal(deal));
  const [touched, setTouched] = useState<TouchedFields>({});
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<DealFormErrors>({});
  const [notice, setNotice] = useState<EditNotice | null>(null);
  const [noticeKey, setNoticeKey] = useState(0);
  const [checking, setChecking] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const inputs = useRef<Partial<Record<DealFormField, HTMLInputElement | null>>>({});

  const changed = changedFields(deal, values);
  const dirty = changed.length > 0;
  const busy = pending || checking;
  const errors = shownEditErrors({ deal, values, touched, submitted, server });

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  // Starts on the title, the field most often corrected.
  useEffect(() => {
    inputs.current.title?.focus();
  }, []);

  const focusField = (field: DealFormField) => {
    // The inputs are disabled while a request runs; wait for the re-enabled ones.
    requestAnimationFrame(() => {
      (inputs.current[field] ?? document.getElementById(EDIT_FIELD_IDS[field]))?.focus();
    });
  };

  const show = (next: EditNotice | null) => {
    setNotice(next);
    setNoticeKey((key) => key + 1);
  };

  const onSubmit = async () => {
    if (busy || !dirty) return;
    setSubmitted(true);

    const first = firstEditErrorField(validateEditForm(deal, values));
    if (first) {
      focusField(first);
      return;
    }

    // `null`: another save is already running (a double click or a double Enter).
    const outcome = await submit(toUpdateBody(deal, values));
    if (outcome === null) return;

    if (outcome.ok) {
      onSaved(outcome.data);
      return;
    }

    const result = updateDealNotice(outcome);
    const fromApi = fieldErrorsFromApi(outcome.error);
    setServer(fromApi.fields);
    const field = firstEditErrorField(fromApi.fields);
    if (fromApi.general.length > 0) show({ tone: 'error', message: fromApi.general.join(' ') });
    else if (field) setNotice(null);
    else show({ tone: result.tone, message: result.message });
    if (field) focusField(field);

    // The answer does not say what the server did, or the deal moved on: read it once.
    if (result.refresh) {
      setChecking(true);
      const read = await recheck();
      setChecking(false);
      // The typed values are the ones that were sent: the fields were off while it ran.
      show(reconcileNotice(result, read, read?.ok ? hasChanges(read.data, values) : true));
    }
  };

  const cancel = () => {
    if (busy) return;
    if (dirty) setConfirmCancel(true);
    else onCancel();
  };

  return (
    <>
      <EditDealForm
        values={values}
        errors={errors}
        pending={pending}
        checking={checking}
        canSave={dirty}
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
      />
      <ConfirmDiscardDialog
        open={confirmCancel}
        title="Discard your changes?"
        description="The changes you made to this deal have not been saved."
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
