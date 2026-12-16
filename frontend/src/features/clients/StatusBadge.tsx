import type { ClientStatus } from '@/lib/api/endpoints/clients';
import { CLIENT_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<ClientStatus, string> = {
  LEAD: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  INACTIVE: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  LOST: 'bg-rose-50 text-rose-700 ring-rose-600/20',
};

const FALLBACK_STYLE = 'bg-slate-100 text-slate-600 ring-slate-500/20';

// The status as a coloured label. A status this app does not know yet (the API may add one) is
// shown as it came, in a neutral colour, instead of breaking the table.
export function StatusBadge({ status }: { status: ClientStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        STATUS_STYLES[status] ?? FALLBACK_STYLE,
      )}
    >
      {CLIENT_STATUS_LABELS[status] ?? status}
    </span>
  );
}
