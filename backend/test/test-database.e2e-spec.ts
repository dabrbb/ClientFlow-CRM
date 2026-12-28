import { isTestDatabaseName, testDatabaseUrl } from './support/test-database';

// The guard that keeps the tests, which empty every table, away from a real database.
describe('the address of the test database', () => {
  const from = (TEST_DATABASE_URL?: string, rest: Record<string, string> = {}) =>
    testDatabaseUrl({ TEST_DATABASE_URL, ...rest });

  it('is the database of docker-compose.test.yml by default', () => {
    expect(from()).toMatch(/@127\.0\.0\.1:5434\/clientflow_test$/);
  });

  it('never comes from DATABASE_URL', () => {
    const DATABASE_URL = 'postgresql://user:pass@localhost:5433/clientflow';

    expect(from(undefined, { DATABASE_URL })).not.toContain('5433');
  });

  it.each(['postgresql://u:p@db:5432/ci_test', 'postgres://u:p@localhost/my_test'])(
    'accepts %s',
    (url) => {
      expect(from(url)).toBe(url);
    },
  );

  it.each([
    ['the main database', 'postgresql://u:hidden@localhost:5433/clientflow'],
    ['a name with "test" in the wrong place', 'postgresql://u:hidden@localhost/test_clientflow'],
    ['nothing but the suffix', 'postgresql://u:hidden@localhost/_test'],
    ['no name', 'postgresql://u:hidden@localhost'],
    ['a suffix that belongs to a parameter', 'postgresql://u:hidden@localhost/clientflow?x=_test'],
    ['another host in a parameter', 'postgresql://u:hidden@localhost/my_test?host=production'],
    ['a fragment', 'postgresql://u:hidden@localhost/clientflow#_test'],
    ['another protocol', 'mysql://u:hidden@localhost/my_test'],
    ['an empty value', ''],
    ['text that is not an address', 'hidden my_test'],
  ])('refuses %s, without showing the password', (_label, url) => {
    let message = '';
    try {
      from(url);
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).not.toBe('');
    expect(message).not.toContain('hidden');
  });

  it.each([
    ['clientflow_test', true],
    ['clientflow', false],
    ['clientflow_test2', false],
    ['_test', false],
    ['', false],
  ])('the name %j is a test database: %s', (name, expected) => {
    expect(isTestDatabaseName(name)).toBe(expected);
  });
});
