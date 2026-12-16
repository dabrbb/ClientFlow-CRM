// The router's default search handling JSON-parses values: `?search=123` arrives as the number 123,
// `?search=1.50` as 1.5 (the text is lost) and `?search=null` as null. Every value here stays the
// text that is in the URL, and each route's validator turns it into what it needs. Only /login and
// /clients have search parameters, and /login's `redirect` is a plain path, so nothing else changes.

export type RawSearch = Record<string, string | string[]>;

export function parseSearch(searchString: string): RawSearch {
  const params = new URLSearchParams(
    searchString.startsWith('?') ? searchString.slice(1) : searchString,
  );
  // No prototype, so a crafted `__proto__` key stays an ordinary key.
  const result: RawSearch = Object.create(null) as RawSearch;
  for (const [key, value] of params) {
    const previous = result[key];
    if (previous === undefined) result[key] = value;
    else result[key] = Array.isArray(previous) ? [...previous, value] : [previous, value];
  }
  return result;
}

export function stringifySearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
        params.append(key, String(item));
      }
    }
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}
