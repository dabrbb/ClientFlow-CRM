import { Link } from '@tanstack/react-router';
import { SectionCard } from '@/features/dashboard/SectionCard';
import { formatCount, formatDate } from '@/lib/format';
import { CLIENT_STATUS_LABELS } from '@/lib/labels';
import { dashboardApi } from '@/lib/api/endpoints/dashboard';
import { useApiResource } from '@/lib/use-api-resource';

export function RecentClients({ isAdmin, refreshKey }: { isAdmin: boolean; refreshKey: number }) {
  const resource = useApiResource((signal) => dashboardApi.getRecentClients(signal), refreshKey);

  return (
    <SectionCard
      title="Recent clients"
      description={isAdmin ? 'The newest clients.' : 'The newest clients assigned to you.'}
      resource={resource}
      isEmpty={(page) => page.data.length === 0}
      empty={isAdmin ? 'There are no clients yet.' : 'No clients are assigned to you yet.'}
    >
      {(page) => (
        <div className="grid gap-3">
          <ul className="grid gap-3">
            {page.data.map((client) => (
              <li key={client.id} className="flex items-center gap-3 text-sm">
                <Link
                  to="/clients/$clientId"
                  params={{ clientId: String(client.id) }}
                  className="min-w-0 flex-1 truncate rounded-sm font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {client.name}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {CLIENT_STATUS_LABELS[client.status]}
                </span>
                <span className="w-24 text-right text-xs text-muted-foreground">
                  {formatDate(client.createdAt)}
                </span>
              </li>
            ))}
          </ul>
          {page.meta.total > page.data.length && (
            <p className="text-xs text-muted-foreground">
              Showing {page.data.length} of {formatCount(page.meta.total)} clients.
            </p>
          )}
        </div>
      )}
    </SectionCard>
  );
}
