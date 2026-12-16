const PLACEHOLDER_ORIGIN = 'http://app.invalid';
const MAX_LENGTH = 2048;

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

// The login page takes a `redirect` from the URL, which anyone can craft. Only a path inside this
// app is accepted (open-redirect protection); anything else returns undefined and the caller falls
// back to the default page. Control characters are checked on the raw text because URL parsing
// silently strips tabs and newlines ("/\t/evil.com" would become "//evil.com").
export function sanitizeRedirect(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw === '' || raw.length > MAX_LENGTH) return undefined;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return undefined;
  if (hasControlCharacter(raw)) return undefined;

  let url: URL;
  try {
    url = new URL(raw, PLACEHOLDER_ORIGIN);
  } catch {
    return undefined;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return undefined;

  // Sending someone back to the login page would loop.
  if (url.pathname === '/login' || url.pathname.startsWith('/login/')) return undefined;

  // Normalization can create a leading '//' ("/.//evil.com" -> "//evil.com"), which a browser
  // would read as another host.
  if (url.pathname.startsWith('//')) return undefined;

  return `${url.pathname}${url.search}${url.hash}`;
}

// Search validation of the login route. The key is always present on purpose: the router merges the
// raw URL search with the validated one, so a missing key would let the unsafe raw value through.
export function validateLoginSearch(search: Record<string, unknown>): {
  redirect: string | undefined;
} {
  return { redirect: sanitizeRedirect(search.redirect) };
}
