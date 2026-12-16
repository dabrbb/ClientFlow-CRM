import {
  Building2,
  CalendarClock,
  CircleCheck,
  CircleX,
  Coins,
  Handshake,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAmount, formatCount } from '@/features/dashboard/format';
import { dashboardApi, type DashboardTotals } from '@/lib/api/endpoints/dashboard';
import { getErrorMessage } from '@/lib/api/errors';
import { useApiResource } from '@/lib/use-api-resource';

interface Kpi {
  title: string;
  hint: string;
  icon: LucideIcon;
  value: (totals: DashboardTotals) => string;
}

function buildKpis(isAdmin: boolean): Kpi[] {
  return [
    {
      title: 'Clients',
      hint: isAdmin ? 'All active clients, pool included' : 'Assigned to you',
      icon: Building2,
      value: (t) => formatCount(t.clients),
    },
    {
      title: 'Active deals',
      hint: 'New, qualification, negotiation',
      icon: Handshake,
      value: (t) => formatCount(t.activeDeals),
    },
    {
      title: 'Won deals',
      hint: 'Closed as won',
      icon: CircleCheck,
      value: (t) => formatCount(t.wonDeals),
    },
    {
      title: 'Lost deals',
      hint: 'Closed as lost',
      icon: CircleX,
      value: (t) => formatCount(t.lostDeals),
    },
    {
      title: 'Tasks today',
      hint: 'Due today (UTC)',
      icon: CalendarClock,
      value: (t) => formatCount(t.tasksToday),
    },
    {
      // The API has no currency, so this is a plain number.
      title: 'Total won value',
      hint: 'Sum of won deals',
      icon: Coins,
      value: (t) => formatAmount(t.revenue),
    },
  ];
}

const GRID = 'grid grid-cols-2 gap-4 sm:grid-cols-3';

export function KpiGrid({ isAdmin, refreshKey }: { isAdmin: boolean; refreshKey: number }) {
  const { status, data, error, reload } = useApiResource(
    (signal) => dashboardApi.getTotals(signal),
    refreshKey,
  );
  const kpis = buildKpis(isAdmin);

  if (data === null && status === 'error') {
    return (
      <Card role="alert">
        <CardContent className="grid gap-3">
          <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
          <div>
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className={GRID} aria-busy={status === 'loading'}>
      {kpis.map((kpi) => (
        <Card key={kpi.title} size="sm" className="min-w-0">
          <CardContent className="grid gap-1">
            <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
              <span className="truncate">{kpi.title}</span>
              <kpi.icon className="size-4 shrink-0" aria-hidden="true" />
            </div>
            {data === null ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <p className="truncate text-2xl font-semibold tabular-nums">{kpi.value(data)}</p>
            )}
            <p className="text-xs text-muted-foreground">{kpi.hint}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
