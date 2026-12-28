// The e2e tests empty every table, so they must never reach a database that somebody uses. The
// address comes from here only, never from DATABASE_URL or backend/.env.

// The database of docker-compose.test.yml.
const DEFAULT_URL = 'postgresql://clientflow_test:clientflow_test@127.0.0.1:5434/clientflow_test';

const REQUIRED_SUFFIX = '_test';

export function isTestDatabaseName(name: string): boolean {
  return name.endsWith(REQUIRED_SUFFIX) && name.length > REQUIRED_SUFFIX.length;
}

// Returns the address of the test database or throws. The messages never contain the address: it
// carries a password.
export function testDatabaseUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.TEST_DATABASE_URL ?? DEFAULT_URL;

  let url: URL;
  let name: string;
  try {
    url = new URL(raw);
    name = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid address');
  }

  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new Error('TEST_DATABASE_URL must start with postgresql:// or postgres://');
  }
  // Parameters can redirect the connection (?host=...), past the check of the name below.
  if (url.search !== '' || url.hash !== '') {
    throw new Error('TEST_DATABASE_URL must not have parameters');
  }
  if (!isTestDatabaseName(name)) {
    throw new Error(
      `Refusing to run: the e2e tests empty the database, and "${name}" does not end in ` +
        `"${REQUIRED_SUFFIX}"`,
    );
  }

  return raw;
}
