import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DealsByStage } from '@/features/dashboard/DealsByStage';
import { KpiGrid } from '@/features/dashboard/KpiGrid';
import { MyTasks } from '@/features/dashboard/MyTasks';
import { PoolCard } from '@/features/dashboard/PoolCard';
import { RecentActivity } from '@/features/dashboard/RecentActivity';
import { RecentClients } from '@/features/dashboard/RecentClients';
import { useAuth } from '@/lib/auth/use-auth';

export function DashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  // Bumping this reloads every section at once; each section also reloads on its own.
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">Welcome back, {user?.name}</h2>
          <p className="text-sm text-muted-foreground">
            {isAdmin
              ? 'Figures cover every active client.'
              : 'Figures cover the clients assigned to you.'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setRefreshKey((value) => value + 1)}>
          <RefreshCw aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <KpiGrid isAdmin={isAdmin} refreshKey={refreshKey} />

      <div className="grid gap-4 lg:grid-cols-2">
        <DealsByStage refreshKey={refreshKey} />
        <MyTasks refreshKey={refreshKey} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <RecentClients isAdmin={isAdmin} refreshKey={refreshKey} />
        <PoolCard refreshKey={refreshKey} />
      </div>

      {isAdmin && <RecentActivity refreshKey={refreshKey} />}
    </div>
  );
}
