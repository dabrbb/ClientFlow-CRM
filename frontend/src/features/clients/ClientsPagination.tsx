import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { describeRange } from '@/features/clients/clients-query';
import type { ClientsPage } from '@/lib/api/endpoints/clients';
import { formatCount } from '@/lib/format';

// `page` is the page the URL asks for. While a new page loads, `meta` still describes the rows on
// screen, so the buttons follow the URL (fast repeated clicks keep moving) and the text follows the rows.
export function ClientsPagination({
  meta,
  page,
  loading = false,
  onPage,
}: {
  meta: ClientsPage['meta'];
  page: number;
  /** A request is in flight, so `meta` may still describe the previous page. */
  loading?: boolean;
  onPage: (page: number) => void;
}) {
  const range = describeRange(meta);
  // The rows on screen belong to another page than the URL asks for: say so instead of labelling
  // them as the requested page.
  const switching = loading && meta.page !== page;

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-4 py-3 text-sm"
    >
      {switching ? (
        <p className="text-muted-foreground tabular-nums" role="status">
          Loading page {formatCount(page)}…
        </p>
      ) : (
        <p className="text-muted-foreground">
          Showing <span className="font-medium text-foreground tabular-nums">{range.text}</span>
        </p>
      )}
      <div className="flex items-center gap-2">
        {!switching && (
          <span className="text-muted-foreground tabular-nums">
            Page {formatCount(meta.page)} of {formatCount(meta.pages)}
          </span>
        )}
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft aria-hidden />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= meta.pages}
          onClick={() => onPage(page + 1)}
        >
          Next
          <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
