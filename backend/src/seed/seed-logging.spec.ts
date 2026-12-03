import {
  collectSecrets,
  describeDatabaseTarget,
  errorMessage,
  redactSecrets,
} from './seed-logging';

const URL_WITH_SECRET = 'postgresql://clientflow:s3cr3t-Pa55@db:5432/clientflow?sslmode=require';

describe('describeDatabaseTarget', () => {
  it('shows host, port and database only', () => {
    expect(describeDatabaseTarget(URL_WITH_SECRET)).toBe('db:5432/clientflow');
  });

  it('omits the port when the URL has none', () => {
    expect(describeDatabaseTarget('postgres://u:p@example.com/app')).toBe('example.com/app');
  });

  it('never contains the user, the password or the query string', () => {
    const text = describeDatabaseTarget(
      'postgresql://admin:hunter2@host:5433/crm?password=hunter2',
    );

    expect(text).toBe('host:5433/crm');
    expect(text).not.toContain('admin');
    expect(text).not.toContain('hunter2');
  });

  it('prints a fixed placeholder, not the input, when the URL cannot be parsed', () => {
    const text = describeDatabaseTarget('not a url with secret-value');

    expect(text).not.toContain('secret-value');
  });
});

describe('collectSecrets', () => {
  it('collects the whole URL, the password inside it (raw and decoded) and the admin password', () => {
    const secrets = collectSecrets({
      DATABASE_URL: 'postgresql://u:p%40ss@db:5432/x',
      SEED_ADMIN_PASSWORD: 'admin-secret',
    });

    expect(secrets).toEqual(
      expect.arrayContaining(['postgresql://u:p%40ss@db:5432/x', 'p%40ss', 'p@ss', 'admin-secret']),
    );
  });

  it('keeps the whole string when the URL cannot be parsed', () => {
    expect(collectSecrets({ DATABASE_URL: 'garbage password=abc' })).toEqual([
      'garbage password=abc',
    ]);
  });

  it('is empty when nothing is set', () => {
    expect(collectSecrets({})).toEqual([]);
  });
});

describe('redactSecrets', () => {
  it('replaces every occurrence of every secret', () => {
    const text = `connect to ${URL_WITH_SECRET} failed; password s3cr3t-Pa55 rejected; s3cr3t-Pa55`;

    const result = redactSecrets(text, collectSecrets({ DATABASE_URL: URL_WITH_SECRET }));

    expect(result).not.toContain('s3cr3t-Pa55');
    expect(result).not.toContain('clientflow:');
    expect(result).toContain('***');
  });

  it('redacts a percent-decoded password echoed by a library', () => {
    const env = { DATABASE_URL: 'postgresql://u:p%40ss%23word@db:5432/x' };

    const result = redactSecrets(
      'password authentication failed for p@ss#word',
      collectSecrets(env),
    );

    expect(result).not.toContain('p@ss#word');
  });

  it('replaces the longer secret first, so no fragment of it is left behind', () => {
    const result = redactSecrets('value=abcdef', ['abc', 'abcdef']);

    expect(result).toBe('value=***');
  });

  it('ignores empty secrets and leaves a clean text alone', () => {
    expect(redactSecrets('nothing to hide', ['', 'xyz'])).toBe('nothing to hide');
  });
});

describe('errorMessage', () => {
  it('reads the message of an Error and stringifies anything else', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage('plain')).toBe('plain');
    expect(errorMessage(42)).toBe('42');
  });
});
