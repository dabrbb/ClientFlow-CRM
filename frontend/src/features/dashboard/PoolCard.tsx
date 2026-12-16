import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/features/dashboard/SectionCard';
import { formatCount } from '@/features/dashboard/format';
import { dashboardApi } from '@/lib/api/endpoints/dashboard';
import { useApiResource } from '@/lib/use-api-resource';

export function PoolCard({ refreshKey }: { refreshKey: number }) {
  const resource = useApiResource((signal) => dashboardApi.getPoolTotal(signal), refreshKey);

  return (
    <SectionCard
      title="Client pool"
      description="Clients with no manager, waiting to be claimed."
      resource={resource}
      isEmpty={(total) => total === 0}
      empty="The pool is empty: every client has a manager."
      skeletonRows={2}
    >
      {(total) => (
        <div className="grid gap-3">
          <p className="text-3xl font-semibold tabular-nums">{formatCount(total)}</p>
          <div>
            <Button asChild variant="outline" size="sm">
              <Link to="/clients">Go to Clients</Link>
            </Button>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
