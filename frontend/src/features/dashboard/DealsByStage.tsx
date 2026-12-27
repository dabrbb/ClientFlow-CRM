import { Link } from '@tanstack/react-router';
import { SectionCard } from '@/features/dashboard/SectionCard';
import { countByStage, openDealsValue, stageShares } from '@/features/dashboard/compute';
import { formatAmount, formatCount } from '@/lib/format';
import { STAGE_LABELS } from '@/lib/labels';
import { dashboardApi } from '@/lib/api/endpoints/dashboard';
import { useApiResource } from '@/lib/use-api-resource';
import { cn } from '@/lib/utils';

const STAGE_COLORS = {
  NEW: 'bg-slate-400',
  QUALIFICATION: 'bg-sky-500',
  NEGOTIATION: 'bg-amber-500',
  WON: 'bg-emerald-500',
  LOST: 'bg-rose-400',
} as const;

export function DealsByStage({ refreshKey }: { refreshKey: number }) {
  const resource = useApiResource((signal) => dashboardApi.getDeals(signal), refreshKey);

  return (
    <SectionCard
      title="Deals by stage"
      description="Every deal you can see, by its current stage."
      resource={resource}
      isEmpty={(deals) => deals.length === 0}
      empty="No deals yet."
    >
      {(deals) => {
        const stats = countByStage(deals);
        const shares = stageShares(stats);
        const summary = stats
          .map((stat) => `${STAGE_LABELS[stat.stage]}: ${stat.count}`)
          .join(', ');

        return (
          <div className="grid gap-4">
            {/* The numbers are in the list below; the bar is a picture of them. */}
            <div
              className="flex h-3 w-full overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={`Deals by stage. ${summary}`}
            >
              {stats.map((stat, index) =>
                stat.count > 0 ? (
                  <div
                    key={stat.stage}
                    className={cn('h-full', STAGE_COLORS[stat.stage])}
                    style={{ width: `${shares[index]}%` }}
                  />
                ) : null,
              )}
            </div>
            <ul className="grid gap-2 text-sm">
              {stats.map((stat) => (
                <li key={stat.stage} className="flex items-center gap-2">
                  <span
                    className={cn('size-2.5 shrink-0 rounded-full', STAGE_COLORS[stat.stage])}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    <Link
                      to="/deals"
                      search={{ stage: stat.stage }}
                      className="rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {STAGE_LABELS[stat.stage]}
                    </Link>
                  </span>
                  <span className="font-medium tabular-nums">{formatCount(stat.count)}</span>
                  <span className="w-28 text-right text-muted-foreground tabular-nums">
                    {formatAmount(stat.value)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Value of open deals (new, qualification, negotiation):{' '}
              <span className="font-medium text-foreground tabular-nums">
                {formatAmount(openDealsValue(stats))}
              </span>
            </p>
          </div>
        );
      }}
    </SectionCard>
  );
}
