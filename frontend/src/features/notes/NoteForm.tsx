import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { isBlank, noteCounter, noteError } from '@/features/notes/note-form';

// The text field of a note with its buttons. It holds no state: everything comes in as props, so
// every state renders on its own.
export function NoteForm({
  id,
  label,
  value,
  pending,
  submitLabel,
  pendingLabel,
  submitDisabled = false,
  notice,
  autoFocus,
  onChange,
  onSubmit,
  onCancel,
}: {
  id: string;
  label: string;
  value: string;
  pending: boolean;
  submitLabel: string;
  pendingLabel: string;
  /** More reasons to keep the button off than a blank or too long text. */
  submitDisabled?: boolean;
  /** Above the field: what went wrong with the last attempt. */
  notice?: ReactNode;
  /** Take the focus on mount (a form the user has just opened). */
  autoFocus?: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
  /** Left out, there is no Cancel button. */
  onCancel?: () => void;
}) {
  const error = noteError(value);
  const counter = noteCounter(value);
  const errorId = `${id}-error`;
  return (
    <form
      noValidate
      aria-busy={pending}
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {notice}
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        autoFocus={autoFocus}
        value={value}
        disabled={pending}
        className="max-h-80"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {counter && <span className="mr-auto text-xs text-muted-foreground">{counter}</span>}
        {onCancel && (
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          size="sm"
          disabled={pending || submitDisabled || isBlank(value) || error !== null}
        >
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
