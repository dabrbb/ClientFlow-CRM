// Reads and checks the build-time configuration once, so a missing or malformed value fails with a
// clear message at startup instead of as a confusing network error later.

export function readApiUrl(raw: string | undefined): string {
  if (!raw || raw.trim() === '') {
    throw new Error('VITE_API_URL is not set. Copy frontend/.env.example to frontend/.env.');
  }

  // A path such as /api: the API is behind the same address as the page (the Docker setup).
  const path = raw.trim();
  if (/^\/[\w-]/.test(path)) return path.replace(/\/+$/, '');

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error(`VITE_API_URL "${raw}" is not a valid URL.`);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`VITE_API_URL must start with http:// or https://, got "${raw}".`);
  }

  // Requests are built as `${API_URL}/path`, so keep the value without a trailing slash.
  return url.href.replace(/\/+$/, '');
}

export const env = {
  API_URL: readApiUrl(import.meta.env.VITE_API_URL),
} as const;
