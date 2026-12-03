import { SeedEnv } from 'src/seed/seed-config';

const HIDDEN = '***';

// Where the seed is about to write, without the credentials: "host:port/database".
// The raw DATABASE_URL (user, password, query string) is never printed.
export function describeDatabaseTarget(databaseUrl: string): string {
  try {
    const url = new URL(databaseUrl);

    return `${url.hostname}${url.port ? `:${url.port}` : ''}${url.pathname}`;
  } catch {
    return '<unparseable DATABASE_URL, hidden>';
  }
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Every value that must never reach a log line: the whole DATABASE_URL, the password inside it
// (raw and percent-decoded) and the admin password.
export function collectSecrets(env: SeedEnv): string[] {
  const secrets: string[] = [];

  const databaseUrl = env.DATABASE_URL;
  if (databaseUrl) {
    secrets.push(databaseUrl);
    try {
      const { password } = new URL(databaseUrl);
      if (password) {
        secrets.push(password, safeDecode(password));
      }
    } catch {
      // Not a parseable URL: the whole string is still redacted above.
    }
  }

  if (env.SEED_ADMIN_PASSWORD) {
    secrets.push(env.SEED_ADMIN_PASSWORD);
  }

  return secrets;
}

// Library errors (pg, Prisma) can echo connection details. Anything printed from a caught
// error goes through here first; longer secrets are replaced first so a short one cannot
// leave a fragment of a long one behind.
export function redactSecrets(text: string, secrets: readonly string[]): string {
  return [...new Set(secrets)]
    .filter((secret) => secret !== '')
    .sort((a, b) => b.length - a.length)
    .reduce((result, secret) => result.split(secret).join(HIDDEN), text);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
