import { parseId } from '@/lib/parse-id';

// The id in /clients/:id: a plain positive whole number, anything else is "no such client" and is
// never sent to the API. (A client id is also capped by the safe-integer range only.)
export function parseClientId(raw: unknown): number | null {
  return parseId(raw);
}
