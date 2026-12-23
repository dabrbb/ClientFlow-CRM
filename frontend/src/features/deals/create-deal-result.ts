import { filterDeals, type DealsPageParams } from '@/features/deals/deals-query';
import type { DealNotice } from '@/features/deals/deal-notice';
import type { Deal } from '@/lib/api/endpoints/deals';

// What the Deals page shows after the dialog has closed: the notice's text, and for a created deal
// a link to it. Pure, so it is tested without a page.

export interface CreateResult {
  notice: DealNotice;
  /** The deal the API returned; null when the outcome is unknown. */
  deal: Deal | null;
}

export interface PageMessage {
  tone: DealNotice['tone'];
  message: string;
  /** The id to open, or null for no link. */
  openDealId: number | null;
}

export const HIDDEN_BY_FILTERS = 'It is hidden by the current search and filters.';

// A created deal that the list's own search, stage and client filters would not show is said to be
// hidden: the check is the list's own filter (filterDeals), not a second one.
export function describeResult(result: CreateResult, params: DealsPageParams): PageMessage {
  const { notice, deal } = result;
  if (notice.outcome !== 'done' || deal === null) {
    return { tone: notice.tone, message: notice.message, openDealId: null };
  }
  const hidden = filterDeals([deal], params).length === 0;
  return {
    tone: notice.tone,
    message: hidden ? `${notice.message} ${HIDDEN_BY_FILTERS}` : notice.message,
    openDealId: deal.id,
  };
}
