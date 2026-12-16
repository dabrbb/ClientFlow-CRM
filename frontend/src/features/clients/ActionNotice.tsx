import { useEffect, useRef, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// An inline message about what an action did. It takes focus when it appears: the button that was
// pressed may be gone by then, and focus would otherwise fall back to the top of the page.
// Remount it (with a new `key`) for every new message so each one is announced and focused.
export function ActionNotice({
  tone,
  message,
  link,
  onDismiss,
}: {
  tone: 'success' | 'error';
  message: string;
  /** Shown after the message, e.g. a link. */
  link?: ReactNode;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  const Icon = tone === 'success' ? CircleCheck : CircleAlert;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={tone === 'success' ? 'status' : 'alert'}
      className={cn(
        'flex items-start gap-3 rounded-lg border px-4 py-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        tone === 'success'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
          : 'border-destructive/30 bg-destructive/5 text-destructive',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words">
        {message}
        {link ? <> {link}</> : null}
      </p>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={onDismiss}>
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
