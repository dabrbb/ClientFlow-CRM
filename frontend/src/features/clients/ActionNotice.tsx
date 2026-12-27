import { useEffect, useRef, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// An inline message about what an action did. It takes focus when it appears: the button that was
// pressed may be gone by then, and focus would otherwise fall back to the top of the page.
// Remount it (with a new `key`) for every new message so each one is announced and focused.
export function ActionNotice({
  id,
  tone,
  message,
  link,
  onDismiss,
}: {
  /** For code that has to move focus here after something else (a closing dialog) took it. */
  id?: string;
  /** `warning` is for an outcome that is not known: neither a success nor a plain failure. */
  tone: 'success' | 'error' | 'warning';
  message: string;
  /** Shown after the message, e.g. a link. */
  link?: ReactNode;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  const Icon = tone === 'success' ? CircleCheck : tone === 'warning' ? TriangleAlert : CircleAlert;
  return (
    <div
      ref={ref}
      id={id}
      tabIndex={-1}
      role={tone === 'success' ? 'status' : 'alert'}
      className={cn(
        'flex items-start gap-3 rounded-lg border px-4 py-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        tone === 'success'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
          : tone === 'warning'
            ? 'border-amber-300 bg-amber-50 text-amber-950'
            : 'border-destructive/30 bg-destructive/5 text-destructive',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {/* `anywhere`, not `break-words`: only it lets a long name shrink a grid around the notice. */}
      <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {message}
        {link ? <> {link}</> : null}
      </p>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={onDismiss}>
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
