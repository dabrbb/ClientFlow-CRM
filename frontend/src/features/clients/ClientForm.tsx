import type { Ref } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ActionNotice } from '@/features/clients/ActionNotice';
import type {
  ClientFormErrors,
  ClientFormField,
  ClientFormValues,
} from '@/features/clients/client-form';
import {
  FIELD_IDS,
  FIELD_ORDER,
  errorId,
  hintId,
} from '@/features/clients/create-client-form-state';

const FIELD_COPY: Record<
  ClientFormField,
  { label: string; hint: string; type: string; autoComplete: string; inputMode?: 'tel' | 'email' }
> = {
  name: {
    label: 'Name',
    hint: 'Required, 2 to 100 characters.',
    type: 'text',
    autoComplete: 'off',
  },
  email: {
    label: 'Email',
    hint: 'Optional.',
    type: 'email',
    autoComplete: 'off',
    inputMode: 'email',
  },
  phone: {
    label: 'Phone',
    hint: 'Optional, 5 to 30 characters.',
    type: 'tel',
    autoComplete: 'off',
    inputMode: 'tel',
  },
};

// The fields and buttons of the "New client" form. It holds no state: everything comes in as
// props, so every state (empty, errors, sending, an answer from the API) renders on its own.
export function ClientForm({
  values,
  errors,
  pending,
  notice,
  noticeKey,
  fieldRef,
  onChange,
  onBlur,
  onSubmit,
  onCancel,
  onDismissNotice,
}: {
  values: ClientFormValues;
  /** Only the errors that are to be shown (see shownErrors). */
  errors: ClientFormErrors;
  pending: boolean;
  /** A message about the whole request (403, a general 400); null for none. */
  notice: string | null;
  /** A new value remounts the notice, so it is announced and focused again. */
  noticeKey: number;
  fieldRef: (field: ClientFormField) => Ref<HTMLInputElement>;
  onChange: (field: ClientFormField, value: string) => void;
  onBlur: (field: ClientFormField) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onDismissNotice: () => void;
}) {
  return (
    <form
      noValidate
      aria-busy={pending}
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {notice && (
        <ActionNotice key={noticeKey} tone="error" message={notice} onDismiss={onDismissNotice} />
      )}

      {FIELD_ORDER.map((field) => {
        const copy = FIELD_COPY[field];
        const error = errors[field];
        return (
          <div key={field} className="grid gap-1.5">
            <Label htmlFor={FIELD_IDS[field]}>{copy.label}</Label>
            <Input
              id={FIELD_IDS[field]}
              ref={fieldRef(field)}
              name={field}
              type={copy.type}
              inputMode={copy.inputMode}
              autoComplete={copy.autoComplete}
              value={values[field]}
              disabled={pending}
              required={field === 'name'}
              aria-required={field === 'name' ? true : undefined}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${hintId(field)} ${errorId(field)}` : hintId(field)}
              onChange={(event) => onChange(field, event.target.value)}
              onBlur={() => onBlur(field)}
            />
            <p id={hintId(field)} className="text-xs text-muted-foreground">
              {copy.hint}
            </p>
            {error && (
              <p id={errorId(field)} className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              Creating…
            </>
          ) : (
            'Create client'
          )}
        </Button>
      </div>
    </form>
  );
}
