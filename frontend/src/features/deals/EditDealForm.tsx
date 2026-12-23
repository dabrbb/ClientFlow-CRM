import type { Ref } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { EDIT_FIELD_IDS, EDIT_FIELD_ORDER } from '@/features/deals/edit-deal-form-state';
import type { EditNotice } from '@/features/deals/edit-deal-notice';
import type { DealFormErrors, DealFormField, DealFormValues } from '@/features/deals/deal-form';

const COPY: Record<DealFormField, { label: string; hint: string; type: string }> = {
  title: { label: 'Title', hint: 'Required, 2 to 100 characters.', type: 'text' },
  value: {
    label: 'Value',
    hint: 'Optional. Digits and one dot, up to 2 decimals. Clear the field to remove the value.',
    type: 'text',
  },
  expectedCloseDate: {
    label: 'Expected close date',
    hint: 'Optional. Clear the field to remove the date.',
    type: 'date',
  },
};

// The fields and buttons of the edit-deal form. It holds no state: everything comes in as props,
// so every state (untouched, errors, sending, checking, an answer from the API) renders on its
// own. The client and the stage are not fields here.
export function EditDealForm({
  values,
  errors,
  pending,
  checking,
  canSave,
  notice,
  noticeKey,
  fieldRef,
  onChange,
  onBlur,
  onSubmit,
  onCancel,
  onDismissNotice,
}: {
  values: DealFormValues;
  /** Only the errors that are to be shown (see shownEditErrors). */
  errors: DealFormErrors;
  /** A save is running. */
  pending: boolean;
  /** The deal is being read again after an unknown outcome; nothing can be sent meanwhile. */
  checking: boolean;
  /** Something really changed and is valid enough to try; the button is off otherwise. */
  canSave: boolean;
  notice: EditNotice | null;
  /** A new value remounts the notice, so it is announced and focused again. */
  noticeKey: number;
  fieldRef: (field: DealFormField) => Ref<HTMLInputElement>;
  onChange: (field: DealFormField, value: string) => void;
  onBlur: (field: DealFormField) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onDismissNotice: () => void;
}) {
  const busy = pending || checking;
  return (
    <form
      noValidate
      aria-busy={busy}
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {notice && (
        <ActionNotice
          key={noticeKey}
          tone={notice.tone}
          message={notice.message}
          onDismiss={onDismissNotice}
        />
      )}

      {EDIT_FIELD_ORDER.map((field) => {
        const copy = COPY[field];
        const error = errors[field];
        const id = EDIT_FIELD_IDS[field];
        return (
          <div key={field} className="grid gap-1.5">
            <Label htmlFor={id}>{copy.label}</Label>
            <Input
              id={id}
              ref={fieldRef(field)}
              name={field}
              type={copy.type}
              inputMode={field === 'value' ? 'decimal' : undefined}
              autoComplete="off"
              value={values[field]}
              disabled={busy}
              required={field === 'title'}
              aria-required={field === 'title' ? true : undefined}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
              onChange={(event) => onChange(field, event.target.value)}
              onBlur={() => onBlur(field)}
            />
            <p id={`${id}-hint`} className="text-xs text-muted-foreground">
              {copy.hint}
            </p>
            {error && (
              <p id={`${id}-error`} className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !canSave} aria-busy={busy}>
          {busy ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              {pending ? 'Saving…' : 'Checking…'}
            </>
          ) : (
            'Save changes'
          )}
        </Button>
      </div>
    </form>
  );
}
