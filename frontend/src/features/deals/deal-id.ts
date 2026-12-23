import { MAX_DEAL_ID } from '@/lib/api/endpoints/deals';
import { parseId } from '@/lib/parse-id';

// The id in /deals/:id: a plain positive whole number up to MAX_DEAL_ID. Anything else is "no such
// deal" and is never sent to the API.
export function parseDealId(raw: unknown): number | null {
  return parseId(raw, MAX_DEAL_ID);
}
