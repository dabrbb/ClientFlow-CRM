import type { ComponentProps, Ref } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { DealClientPicker } from '@/features/deals/DealClientPicker';
import {
  CREATE_STAGES,
  FIELD_IDS,
  type CreateField,
} from '@/features/deals/create-deal-form-state';
import type { DealFormErrors, DealFormValues } from '@/features/deals/deal-form';
import type { DealStage } from '@/lib/api/endpoints/deals';
import { STAGE_LABELS } from '@/lib/labels';

type TextField = 'title' | 'value' | 'expectedCloseDate';

const COPY: Record<TextField, { label: string; hint: string }> = {
  title: { label: 'Title', hint: 'Required, 2 to 100 characters.' },
  value: { label: 'Value', hint: 'Optional. Digits and one dot, up to 2 decimals, like 3500.50.' },
  expectedCloseDate: { label: 'Expected close date', hint: 'Optional.' },
};

// The fields and buttons of the new-deal form. It holds no state: everything comes in as props, so
// every state (empty, errors, sending, an answer from the API) renders on its own.
export function DealForm({
  values,
  stage,
  errors,
  pending,
  blocked,
  notice,
  noticeKey,
  picker,
  fixedClient,
  fieldRef,
  onChange,
  onStage,
  onBlur,
  onSubmit,
  onCancel,
  onDismissNotice,
}: {
  values: DealFormValues;
  stage: DealStage;
  /** Only the errors that are to be shown (see shownErrors). */
  errors: DealFormErrors;
  pending: boolean;
  /** Nothing can be sent (for example, there is no client to choose); the button stays off. */
  blocked: boolean;
  /** A message about the whole request (403, a general 400, a client that is gone). */
  notice: string | null;
  /** A new value remounts the notice, so it is announced and focused again. */
  noticeKey: number;
  /** The props of the client chooser (see DealClientPicker); null when the client is fixed. */
  picker: Omit<ComponentProps<typeof DealClientPicker>, 'id' | 'pending' | 'error'> | null;
  /** The name of the client the deal is for, when there is nothing to choose. */
  fixedClient?: string;
  fieldRef: (field: TextField) => Ref<HTMLInputElement>;
  onChange: (field: TextField, value: string) => void;
  onStage: (stage: DealStage) => void;
  onBlur: (field: CreateField) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onDismissNotice: () => void;
}) {
  const text = (field: TextField, inputProps: ComponentProps<typeof Input> = {}) => {
    const error = errors[field];
    const id = FIELD_IDS[field];
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={id}>{COPY[field].label}</Label>
        <Input
          id={id}
          ref={fieldRef(field)}
          name={field}
          autoComplete="off"
          value={values[field]}
          disabled={pending}
          required={field === 'title'}
          aria-required={field === 'title' ? true : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
          onChange={(event) => onChange(field, event.target.value)}
          onBlur={() => onBlur(field)}
          {...inputProps}
        />
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {COPY[field].hint}
        </p>
        {error && (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  };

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

      {text('title', { type: 'text' })}

      {picker ? (
        <DealClientPicker
          {...picker}
          id={FIELD_IDS.clientId}
          pending={pending}
          error={errors.clientId}
        />
      ) : (
        <div id={FIELD_IDS.clientId} tabIndex={-1} className="grid gap-2 outline-none">
          <p className="text-sm leading-none font-medium">Client</p>
          <p className="text-sm break-words">{fixedClient}</p>
          {errors.clientId && <p className="text-sm text-destructive">{errors.clientId}</p>}
        </div>
      )}

      {text('value', { type: 'text', inputMode: 'decimal' })}
      {text('expectedCloseDate', { type: 'date' })}

      <div className="grid gap-1.5">
        <Label htmlFor={FIELD_IDS.stage}>Stage</Label>
        <Select
          value={stage}
          disabled={pending}
          onValueChange={(next) => onStage(next as DealStage)}
        >
          <SelectTrigger id={FIELD_IDS.stage} className="w-full" onBlur={() => onBlur('stage')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CREATE_STAGES.map((value) => (
              <SelectItem key={value} value={value}>
                {STAGE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.stage && <p className="text-sm text-destructive">{errors.stage}</p>}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || blocked} aria-busy={pending}>
          {pending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              Creating…
            </>
          ) : (
            'Create deal'
          )}
        </Button>
      </div>
    </form>
  );
}
