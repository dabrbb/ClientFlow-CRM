// class-transformer reads design:type metadata to convert PORT. Nest loads reflect-metadata in
// the running app, but this isolated test has to load it itself.
import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validate } from './env.validation';

type Env = Record<string, string | undefined>;

const DB_PASSWORD = 's3cret-db-pass';
const ACCESS_SECRET = 'valid-access-secret-0123';
const REFRESH_SECRET = 'valid-refresh-secret-0123';

const validEnv: Env = {
  DATABASE_URL: `postgresql://crm_user:${DB_PASSWORD}@localhost:5432/clientflow`,
  PORT: '3000',
  NODE_ENV: 'development',
  JWT_ACCESS_SECRET: ACCESS_SECRET,
  JWT_REFRESH_SECRET: REFRESH_SECRET,
  JWT_ACCESS_EXPIRES: '15m',
  JWT_REFRESH_EXPIRES: '7d',
};

const withEnv = (patch: Env = {}): Env => ({ ...validEnv, ...patch });

const errorMessageOf = (env: Env): string => {
  try {
    validate(env);
  } catch (error) {
    if (error instanceof Error) return error.message;
    throw error;
  }
  throw new Error('Expected validate() to throw');
};

describe('validate', () => {
  describe('a valid configuration', () => {
    it('is accepted and keeps the values', () => {
      expect(validate(withEnv())).toMatchObject({
        DATABASE_URL: validEnv.DATABASE_URL,
        NODE_ENV: 'development',
        JWT_ACCESS_SECRET: ACCESS_SECRET,
        JWT_REFRESH_SECRET: REFRESH_SECRET,
        JWT_ACCESS_EXPIRES: '15m',
        JWT_REFRESH_EXPIRES: '7d',
      });
    });

    it('converts PORT from the string found in process.env to a number', () => {
      const result = validate(withEnv({ PORT: '3000' }));

      expect(result.PORT).toBe(3000);
    });

    it('does not require PORT or NODE_ENV', () => {
      const result = validate(withEnv({ PORT: undefined, NODE_ENV: undefined }));

      expect(result.PORT).toBeUndefined();
      expect(result.NODE_ENV).toBeUndefined();
    });

    it('is not bothered by unrelated variables', () => {
      expect(() => validate(withEnv({ PATH: '/usr/bin', SOME_OTHER_VAR: 'x' }))).not.toThrow();
    });
  });

  describe('TRUST_PROXY_HOPS', () => {
    it.each([undefined, '0', '1', '10'])('accepts %s', (hops) => {
      expect(() => validate(withEnv({ TRUST_PROXY_HOPS: hops }))).not.toThrow();
    });

    it.each(['-1', '1.5', '11', 'true', 'loopback'])('rejects %s', (hops) => {
      expect(errorMessageOf(withEnv({ TRUST_PROXY_HOPS: hops }))).toContain('TRUST_PROXY_HOPS');
    });
  });

  describe('REFRESH_COOKIE_SECURE', () => {
    it.each([undefined, 'true', 'false'])('accepts %s and keeps it as text', (value) => {
      expect(validate(withEnv({ REFRESH_COOKIE_SECURE: value })).REFRESH_COOKIE_SECURE).toBe(value);
    });

    it.each(['', '0', 'no', 'FALSE'])('rejects "%s"', (value) => {
      expect(errorMessageOf(withEnv({ REFRESH_COOKIE_SECURE: value }))).toContain(
        'REFRESH_COOKIE_SECURE',
      );
    });
  });

  describe('PORT', () => {
    it.each(['1', '65535'])('accepts %s', (port) => {
      expect(validate(withEnv({ PORT: port })).PORT).toBe(Number(port));
    });

    it.each(['0', '65536', '3000.5', 'abc', ''])('rejects "%s"', (port) => {
      expect(() => validate(withEnv({ PORT: port }))).toThrow(/PORT/);
    });
  });

  describe('NODE_ENV', () => {
    it.each(['development', 'production', 'test'])('accepts %s', (nodeEnv) => {
      expect(validate(withEnv({ NODE_ENV: nodeEnv })).NODE_ENV).toBe(nodeEnv);
    });

    it('rejects an unknown environment', () => {
      expect(() => validate(withEnv({ NODE_ENV: 'staging' }))).toThrow(/NODE_ENV/);
    });
  });

  describe.each(['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'])('%s', (name) => {
    it('accepts a secret of exactly 16 characters', () => {
      expect(() => validate(withEnv({ [name]: 'x'.repeat(16) }))).not.toThrow();
    });

    it('rejects a secret of 15 characters', () => {
      expect(() => validate(withEnv({ [name]: 'x'.repeat(15) }))).toThrow(new RegExp(name));
    });

    it('rejects an empty secret', () => {
      expect(() => validate(withEnv({ [name]: '' }))).toThrow(new RegExp(name));
    });

    it('rejects a missing secret', () => {
      expect(() => validate(withEnv({ [name]: undefined }))).toThrow(new RegExp(name));
    });
  });

  describe('placeholder and identical secrets', () => {
    const NODE_ENVS = ['development', 'production', 'test', undefined];
    const SECRET_NAMES = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];

    describe.each(NODE_ENVS)('NODE_ENV=%s', (nodeEnv) => {
      it.each(SECRET_NAMES)('rejects a placeholder in %s', (name) => {
        const message = errorMessageOf(
          withEnv({ NODE_ENV: nodeEnv, [name]: 'change-me-LEAK-0123456789' }),
        );

        expect(message).toContain(`${name} still has the placeholder`);
        expect(message).not.toContain('LEAK');
      });

      it('rejects identical secrets without showing them', () => {
        const same = 'identical-LEAK-0123456789';
        const message = errorMessageOf(
          withEnv({ NODE_ENV: nodeEnv, JWT_ACCESS_SECRET: same, JWT_REFRESH_SECRET: same }),
        );

        expect(message).toContain('JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET');
        expect(message).not.toContain('LEAK');
      });
    });

    it.each(['CHANGE-ME-access-0123456789', '  change-me-access-0123456789'])(
      'rejects the variant "%s"',
      (secret) => {
        expect(() => validate(withEnv({ JWT_ACCESS_SECRET: secret }))).toThrow(/placeholder/);
      },
    );

    it('accepts a secret that only contains the words further on', () => {
      const secret = 'x9f2-change-me-0123456789';

      expect(() => validate(withEnv({ JWT_ACCESS_SECRET: secret }))).not.toThrow();
    });

    it('accepts secrets that differ only in letter case: they are different keys', () => {
      expect(() =>
        validate(withEnv({ JWT_REFRESH_SECRET: ACCESS_SECRET.toUpperCase() })),
      ).not.toThrow();
    });

    it('does not call two missing secrets identical', () => {
      const message = errorMessageOf(
        withEnv({ JWT_ACCESS_SECRET: undefined, JWT_REFRESH_SECRET: undefined }),
      );

      expect(message).not.toContain('must be different');
    });

    // The real templates, so a renamed placeholder cannot slip past the rule.
    it.each(['../.env.example', '.env.example'])('the secrets of %s are rejected', (file) => {
      const template = readFileSync(join(process.cwd(), file), 'utf8');

      for (const name of SECRET_NAMES) {
        const value = new RegExp(`^${name}=(.+)$`, 'm').exec(template)?.[1].trim();

        expect(value).toBeDefined();
        expect(() => validate(withEnv({ [name]: value }))).toThrow(/placeholder/);
      }
    });
  });

  describe.each(['JWT_ACCESS_EXPIRES', 'JWT_REFRESH_EXPIRES'])('%s', (name) => {
    it.each(['15m', '1h', '7d', '500ms', '30s', '2w', '1y'])('accepts "%s"', (duration) => {
      expect(validate(withEnv({ [name]: duration }))).toMatchObject({ [name]: duration });
    });

    it.each(['15 m', '15M', '1.5h', '-1d', '', '15min'])('rejects "%s"', (duration) => {
      expect(() => validate(withEnv({ [name]: duration }))).toThrow(new RegExp(name));
    });

    it('rejects a bare number because jsonwebtoken would read it as milliseconds', () => {
      expect(() => validate(withEnv({ [name]: '3600' }))).toThrow(new RegExp(name));
    });

    it('rejects a missing value', () => {
      expect(() => validate(withEnv({ [name]: undefined }))).toThrow(new RegExp(name));
    });
  });

  describe('CORS_ORIGIN', () => {
    it.each([
      'http://localhost:5173',
      'http://localhost:5173,http://127.0.0.1:5173',
      'https://crm.example.com',
    ])('accepts "%s"', (origin) => {
      expect(validate(withEnv({ CORS_ORIGIN: origin })).CORS_ORIGIN).toBe(origin);
    });

    it.each([undefined, '', '  '])('accepts %p, which leaves CORS off', (origin) => {
      expect(() => validate(withEnv({ CORS_ORIGIN: origin }))).not.toThrow();
    });

    it.each([
      '*',
      'http://localhost:5173/',
      'http://localhost:5173/app',
      'localhost:5173',
      'http://localhost:5173,*',
      'http://localhost:5173,',
      'ftp://localhost',
    ])('rejects "%s"', (origin) => {
      expect(() => validate(withEnv({ CORS_ORIGIN: origin }))).toThrow(/CORS_ORIGIN/);
    });

    it('names only CORS_ORIGIN when it is the only broken variable', () => {
      const message = errorMessageOf(withEnv({ CORS_ORIGIN: '*' }));

      expect(message).toContain('wildcard');
      expect(message).not.toContain('DATABASE_URL');
      expect(message).not.toContain('JWT_');
    });
  });

  describe('DATABASE_URL', () => {
    it.each(['postgresql://u:p@localhost:5432/db', 'postgres://u:p@localhost:5432/db'])(
      'accepts %s',
      (url) => {
        expect(() => validate(withEnv({ DATABASE_URL: url }))).not.toThrow();
      },
    );

    it.each(['mysql://u:p@localhost:3306/db', 'postgresql:u@localhost/db', ''])(
      'rejects "%s"',
      (url) => {
        expect(() => validate(withEnv({ DATABASE_URL: url }))).toThrow(/DATABASE_URL/);
      },
    );

    it('rejects a missing value', () => {
      expect(() => validate(withEnv({ DATABASE_URL: undefined }))).toThrow(/DATABASE_URL/);
    });
  });

  describe('error message', () => {
    it('starts with a fixed header', () => {
      expect(errorMessageOf(withEnv({ PORT: 'abc' }))).toMatch(
        /^Invalid environment configuration:/,
      );
    });

    it('names the broken variable and none of the valid ones', () => {
      const message = errorMessageOf(withEnv({ PORT: 'abc' }));

      expect(message).toContain('PORT');
      for (const valid of [
        'DATABASE_URL',
        'NODE_ENV',
        'JWT_ACCESS_SECRET',
        'JWT_REFRESH_SECRET',
        'JWT_ACCESS_EXPIRES',
        'JWT_REFRESH_EXPIRES',
      ]) {
        expect(message).not.toContain(valid);
      }
    });

    it('reports every problem at once, whatever the order', () => {
      const message = errorMessageOf(
        withEnv({
          DATABASE_URL: 'mysql://x',
          PORT: 'abc',
          NODE_ENV: 'staging',
          JWT_ACCESS_SECRET: 'short',
          JWT_REFRESH_SECRET: 'short',
          JWT_ACCESS_EXPIRES: 'soon',
          JWT_REFRESH_EXPIRES: undefined,
        }),
      );

      for (const name of [
        'DATABASE_URL',
        'PORT',
        'NODE_ENV',
        'JWT_ACCESS_SECRET',
        'JWT_REFRESH_SECRET',
        'JWT_ACCESS_EXPIRES',
        'JWT_REFRESH_EXPIRES',
      ]) {
        expect(message).toContain(name);
      }
    });

    it('does not leak JWT secrets that are rejected', () => {
      const message = errorMessageOf(
        withEnv({ JWT_ACCESS_SECRET: 'leaky-access-1', JWT_REFRESH_SECRET: 'leaky-refresh-2' }),
      );

      expect(message).toContain('JWT_ACCESS_SECRET');
      expect(message).not.toContain('leaky-access-1');
      expect(message).not.toContain('leaky-refresh-2');
    });

    it('does not leak the password of a rejected DATABASE_URL', () => {
      const message = errorMessageOf(
        withEnv({ DATABASE_URL: 'mysql://admin:p4ssw0rd-LEAK@db.example.com/crm' }),
      );

      expect(message).toContain('DATABASE_URL');
      expect(message).not.toContain('p4ssw0rd-LEAK');
    });

    it('does not leak valid secrets or the database password while reporting other errors', () => {
      const message = errorMessageOf(withEnv({ PORT: 'abc' }));

      expect(message).not.toContain(ACCESS_SECRET);
      expect(message).not.toContain(REFRESH_SECRET);
      expect(message).not.toContain(DB_PASSWORD);
    });
  });
});
