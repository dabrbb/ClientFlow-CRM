import { Link } from '@tanstack/react-router';
import { cn } from '@/lib/utils';

const TAB =
  'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[status=active]:bg-background data-[status=active]:text-foreground data-[status=active]:shadow-sm';

// The two lists of clients. Each link is "active" only on its own path (`exact`), because /clients is
// also the start of /clients/pool; the router marks the active one with aria-current="page".
// A link carries no search, so switching tabs starts the other list from its defaults.
export function ClientsTabs({ className }: { className?: string }) {
  return (
    <nav
      aria-label="Client lists"
      className={cn('inline-flex w-fit gap-1 rounded-lg bg-muted p-1', className)}
    >
      <Link to="/clients" activeOptions={{ exact: true }} className={TAB}>
        My clients
      </Link>
      <Link to="/clients/pool" activeOptions={{ exact: true }} className={TAB}>
        Pool
      </Link>
    </nav>
  );
}
