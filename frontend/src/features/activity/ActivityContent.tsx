import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { hasFilters, type ActivityPageParams } from '@/features/activity/activity-query';
import { activityParts, type NameOf } from '@/features/activity/describe-activity';
import { ClientsPagination } from '@/features/clients/ClientsPagination';
import { ListCard } from '@/features/clients/ListCard';
import type { Activity, ActivityPage } from '@/lib/api/endpoints/activity';
import { formatDateTime } from '@/lib/format';
import type { ApiResource } from '@/lib/use-api-resource';
import { cn } from '@/lib/utils';

/** Wraps the record's name in a link, or returns it as it is when the record has no page. */
export type RecordLinkRenderer = (
  entry: Pick<Activity, 'entity' | 'entityId'>,
  children: string,
) => ReactNode;

function ActivityList({
  entries,
  nameOf,
  recordLink,
}: {
  entries: readonly Activity[];
  nameOf: NameOf;
  recordLink: RecordLinkRenderer;
}) {
  return (
    <ul className="divide-y" aria-label="Activity">
      {entries.map((entry) => {
        const { who, verb, target, tail, fields } = activityParts(entry, nameOf);
        return (
          <li
            key={entry.id}
            className="grid gap-x-4 gap-y-0.5 px-4 py-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]"
          >
            <span className="text-muted-foreground tabular-nums">
              {formatDateTime(entry.createdAt)}
            </span>
            <span className="[overflow-wrap:anywhere]">
              <span className="font-medium">{who}</span> {verb} {recordLink(entry, target)}
              {tail}
              {fields.length > 0 && (
                <span className="text-muted-foreground"> ({fields.join(', ')})</span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function ActivitySkeleton() {
  return (
    <div className="grid gap-5 p-4">
      {Array.from({ length: 8 }, (_, index) => (
        <Skeleton key={index} className="h-4 w-2/3" />
      ))}
    </div>
  );
}

// The body of the Activity page for one load. It takes the resource and the page state as props and
// holds no hooks, so each state can be rendered alone.
export function ActivityContent({
  resource,
  params,
  nameOf,
  recordLink,
  onPage,
  onClear,
}: {
  resource: Pick<ApiResource<ActivityPage>, 'status' | 'data' | 'error' | 'reload'>;
  params: ActivityPageParams;
  nameOf: NameOf;
  recordLink: RecordLinkRenderer;
  onPage: (page: number) => void;
  onClear: () => void;
}) {
  const loading = resource.status === 'loading';
  return (
    <ListCard resource={resource} loadingLabel="Loading activity" skeleton={<ActivitySkeleton />}>
      {({ data, meta }) => {
        if (data.length > 0) {
          return (
            <>
              <div className={cn('transition-opacity', loading && 'opacity-60')}>
                <ActivityList entries={data} nameOf={nameOf} recordLink={recordLink} />
              </div>
              <ClientsPagination meta={meta} page={params.page} loading={loading} onPage={onPage} />
            </>
          );
        }
        const [text, label, action] =
          meta.total > 0
            ? ([
                'This page does not exist.',
                'Go to the last page',
                () => onPage(meta.pages),
              ] as const)
            : hasFilters(params)
              ? (['No records match your filters.', 'Clear filters', onClear] as const)
              : (['Nothing has been logged yet.', null, null] as const);
        return (
          <div className="grid gap-3 p-6">
            <p className="text-sm text-muted-foreground">{text}</p>
            {label && (
              <div>
                <Button variant="outline" size="sm" onClick={action}>
                  {label}
                </Button>
              </div>
            )}
          </div>
        );
      }}
    </ListCard>
  );
}
