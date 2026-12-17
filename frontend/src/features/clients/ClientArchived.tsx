import { useEffect, useRef, type ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';

// Shown in place of the whole client page once the client is archived: it is gone from every client
// route, so nothing on the page may ask the API about it again. Focus moves here because the button
// that was pressed is gone. The links are passed in so this renders without a router.
export function ClientArchived({
  name,
  back,
  archive,
}: {
  name: string;
  /** "Back to clients", with the list as it was. */
  back: ReactNode;
  /** "View archive". */
  archive: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <Card>
      <CardContent
        ref={ref}
        tabIndex={-1}
        role="status"
        className="grid gap-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <h2 className="text-base font-medium">Client archived</h2>
        <p className="text-sm break-words text-muted-foreground">
          {name} was archived. It is hidden from everyone until an administrator restores it from
          the archive. Nothing was deleted.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {back}
          {archive}
        </div>
      </CardContent>
    </Card>
  );
}
