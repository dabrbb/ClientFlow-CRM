import { INestApplication } from '@nestjs/common';

// CORS_ORIGIN is a comma-separated list of exact origins, e.g. "http://localhost:5173".
// Unset or blank means CORS is not enabled at all: no default origin and never a wildcard, so a
// forgotten variable in production keeps the API closed to browsers of other origins.

// Returns what is wrong with a non-blank value, or undefined when every entry is an exact origin.
export function findCorsOriginProblem(raw: string): string | undefined {
  for (const entry of raw.split(',').map((part) => part.trim())) {
    if (entry === '') {
      return 'CORS_ORIGIN has an empty entry (a stray or doubled comma)';
    }
    if (entry === '*' || entry.includes('*')) {
      return 'CORS_ORIGIN must list exact origins; a wildcard is not allowed';
    }

    let url: URL;
    try {
      url = new URL(entry);
    } catch {
      return `CORS_ORIGIN entry "${entry}" is not a valid origin`;
    }

    // url.origin is the normalized form (lower-case host, no default port, no path), so equality
    // rejects paths, trailing slashes, credentials, "null" and non-HTTP schemes in one check.
    const isHttp = url.protocol === 'http:' || url.protocol === 'https:';
    if (!isHttp || url.origin !== entry) {
      return `CORS_ORIGIN entry "${entry}" must be a bare origin like http://localhost:5173 (http or https, host, optional port, no path or trailing slash)`;
    }
  }

  return undefined;
}

export function parseCorsOrigins(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') {
    return [];
  }

  const problem = findCorsOriginProblem(raw);
  if (problem) {
    throw new Error(problem);
  }

  return [...new Set(raw.split(',').map((part) => part.trim()))];
}

// Returns whether CORS was enabled. Credentials let the listed origins receive and send the refresh
// cookie (see SameOriginGuard); everything else is authenticated with the Bearer header.
export function setupCors(
  app: INestApplication,
  rawOrigins: string | undefined = process.env.CORS_ORIGIN,
): boolean {
  const origins = parseCorsOrigins(rawOrigins);
  if (origins.length === 0) {
    return false;
  }

  app.enableCors({
    origin: origins,
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: true,
  });
  return true;
}
