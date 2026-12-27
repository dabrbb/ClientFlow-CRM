import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api/errors';
import type { ApiResource } from '@/lib/use-api-resource';

interface SectionCardProps<T> {
  title: string;
  description?: string;
  /** In the top corner (a link to the whole list). */
  action?: ReactNode;
  resource: ApiResource<T>;
  isEmpty: (data: T) => boolean;
  empty: string;
  skeletonRows?: number;
  children: (data: T) => ReactNode;
}

// A card that owns its own loading, error and empty states, so one section failing never touches
// another. During a reload the previous data stays on screen (aria-busy marks it as updating).
export function SectionCard<T>({
  title,
  description,
  action,
  resource,
  isEmpty,
  empty,
  skeletonRows = 3,
  children,
}: SectionCardProps<T>) {
  const { status, data, error, reload } = resource;

  let body: ReactNode;
  if (data !== null) {
    body = isEmpty(data) ? (
      <p className="text-sm text-muted-foreground">{empty}</p>
    ) : (
      children(data)
    );
  } else if (status === 'error') {
    body = (
      <div className="grid gap-3" role="alert">
        <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
        <div>
          <Button variant="outline" size="sm" onClick={reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="grid gap-3" role="status" aria-label={`Loading ${title}`}>
        {Array.from({ length: skeletonRows }, (_, index) => (
          <Skeleton key={index} className="h-8 w-full" />
        ))}
      </div>
    );
  }

  return (
    <Card className="min-w-0" aria-busy={status === 'loading'}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
