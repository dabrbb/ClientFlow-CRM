import type { ReactNode, Ref } from 'react';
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
import { FIELD_IDS, FIELD_ORDER } from '@/features/clients/create-client-form-state';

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

// The fields and buttons of the client form (new client, edit client). It holds no state: everything comes in as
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
  ids = FIELD_IDS,
  hints,
  submitLabel = 'Create client',
  pendingLabel = 'Creating…',
  submitDisabled = false,
  children,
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
  /** Input ids, so two forms on one page never share them (default: the new-client form's). */
  ids?: Record<ClientFormField, string>;
  /** Replaces the hint under a field. */
  hints?: Partial<Record<ClientFormField, string>>;
  submitLabel?: string;
  pendingLabel?: string;
  /** The submit button is off while there is nothing to send (it is always off while sending). */
  submitDisabled?: boolean;
  /** More controls after the text fields (the edit form's status). */
  children?: ReactNode;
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
        const hintDomId = `${ids[field]}-hint`;
        const errorDomId = `${ids[field]}-error`;
        return (
          <div key={field} className="grid gap-1.5">
            <Label htmlFor={ids[field]}>{copy.label}</Label>
            <Input
              id={ids[field]}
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
              aria-describedby={error ? `${hintDomId} ${errorDomId}` : hintDomId}
              onChange={(event) => onChange(field, event.target.value)}
              onBlur={() => onBlur(field)}
            />
            <p id={hintDomId} className="text-xs text-muted-foreground">
              {hints?.[field] ?? copy.hint}
            </p>
            {error && (
              <p id={errorDomId} className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}

      {children}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || submitDisabled} aria-busy={pending}>
          {pending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              {pendingLabel}
            </>
          ) : (
            submitLabel
          )}
        </Button>
      </div>
    </form>
  );
}
