import { useEffect, useRef, type ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';

// Shown in place of the whole client page after a manager has taken themselves off the client:
// they can no longer open it, so nothing on the page may ask the API about it again. Focus moves
// here because the button that was pressed is gone.
export function ClientAccessLost({ back }: { back: ReactNode }) {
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
        <h2 className="text-base font-medium">You are no longer a manager of this client</h2>
        <p className="text-sm text-muted-foreground">
          The client is no longer in your list. You cannot open it again unless someone adds you as
          a manager.
        </p>
        <div>{back}</div>
      </CardContent>
    </Card>
  );
}
