import type { DealStage } from '@/lib/api/endpoints/deals';
import { STAGE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

const STAGE_STYLES: Record<DealStage, string> = {
  NEW: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  QUALIFICATION: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  NEGOTIATION: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  WON: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  LOST: 'bg-rose-50 text-rose-700 ring-rose-600/20',
};

const FALLBACK_STYLE = 'bg-slate-100 text-slate-600 ring-slate-500/20';

// The stage of a deal as a coloured label. A stage this app does not know yet (the API may add one)
// is shown as it came, in a neutral colour, instead of breaking the table.
export function StageBadge({ stage }: { stage: DealStage }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        STAGE_STYLES[stage] ?? FALLBACK_STYLE,
      )}
    >
      {STAGE_LABELS[stage] ?? stage}
    </span>
  );
}
