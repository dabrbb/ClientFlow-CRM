import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { describeActivity } from '@/features/activity/describe-activity';
import { SectionCard } from '@/features/dashboard/SectionCard';
import { formatDateTime } from '@/lib/format';
import { dashboardApi } from '@/lib/api/endpoints/dashboard';
import { useApiResource } from '@/lib/use-api-resource';

// Admin only. The page mounts this component for admins alone, so a manager never sends the
// request (the API would answer 403).
export function RecentActivity({ refreshKey }: { refreshKey: number }) {
  const resource = useApiResource((signal) => dashboardApi.getRecentActivity(signal), refreshKey);

  return (
    <SectionCard
      title="Recent activity"
      description="The latest changes made by anyone, newest first."
      action={
        <Button asChild variant="outline" size="sm">
          <Link to="/activity" aria-label="View all activity">
            View all
          </Link>
        </Button>
      }
      resource={resource}
      isEmpty={(page) => page.data.length === 0}
      empty="Nothing has been logged yet."
      skeletonRows={4}
    >
      {(page) => (
        <ul className="grid gap-3">
          {page.data.map((entry) => {
            const { who, what } = describeActivity(entry);
            return (
              <li key={entry.id} className="grid gap-0.5 text-sm">
                <span>
                  <span className="font-medium">{who}</span> {what}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(entry.createdAt)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
