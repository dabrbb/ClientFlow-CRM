import {
  DEFAULT_ADMIN_NAME,
  isProductionEnv,
  parseSeedConfig,
  SeedConfigError,
  SeedEnv,
} from './seed-config';

const PASSWORD = 'correct-horse-battery';

function devEnv(overrides: SeedEnv = {}): SeedEnv {
  return {
    NODE_ENV: 'development',
    SEED_ADMIN_EMAIL: 'admin@example.com',
    SEED_ADMIN_PASSWORD: PASSWORD,
    ...overrides,
  };
}

function messageOf(env: SeedEnv): string {
  try {
    parseSeedConfig(env);
  } catch (error) {
    expect(error).toBeInstanceOf(SeedConfigError);

    return (error as Error).message;
  }
  throw new Error('expected parseSeedConfig to throw');
}

describe('isProductionEnv', () => {
  it.each(['development', 'test'])('%s is not production', (value) => {
    expect(isProductionEnv(value)).toBe(false);
  });

  it.each([undefined, '', 'production', 'Production', 'DEVELOPMENT', 'staging', ' development'])(
    '%p counts as production (fail closed)',
    (value) => {
      expect(isProductionEnv(value)).toBe(true);
    },
  );
});

describe('parseSeedConfig: development and test', () => {
  it.each(['development', 'test'])('accepts a valid admin in NODE_ENV=%s', (nodeEnv) => {
    const config = parseSeedConfig(devEnv({ NODE_ENV: nodeEnv }));

    expect(config).toEqual({
      admin: { email: 'admin@example.com', password: PASSWORD, name: DEFAULT_ADMIN_NAME },
      demo: false,
    });
  });

  it('trims the email and the name but keeps the email case as given', () => {
    const config = parseSeedConfig(
      devEnv({ SEED_ADMIN_EMAIL: '  Boss@Example.com ', SEED_ADMIN_NAME: '  Anna Petrova ' }),
    );

    expect(config.admin.email).toBe('Boss@Example.com');
    expect(config.admin.name).toBe('Anna Petrova');
  });

  it('does not trim the password', () => {
    const config = parseSeedConfig(devEnv({ SEED_ADMIN_PASSWORD: '  spaced password  ' }));

    expect(config.admin.password).toBe('  spaced password  ');
  });

  it('falls back to the default name when SEED_ADMIN_NAME is empty or blank', () => {
    expect(parseSeedConfig(devEnv({ SEED_ADMIN_NAME: '' })).admin.name).toBe(DEFAULT_ADMIN_NAME);
    expect(parseSeedConfig(devEnv({ SEED_ADMIN_NAME: '   ' })).admin.name).toBe(DEFAULT_ADMIN_NAME);
  });

  it('reads SEED_DEMO=true outside production', () => {
    expect(parseSeedConfig(devEnv({ SEED_DEMO: 'true' })).demo).toBe(true);
    expect(parseSeedConfig(devEnv({ SEED_DEMO: 'false' })).demo).toBe(false);
    expect(parseSeedConfig(devEnv({ SEED_DEMO: '' })).demo).toBe(false);
  });

  it('does not modify the environment object it reads', () => {
    const env = devEnv({ SEED_ADMIN_EMAIL: ' admin@example.com ' });
    const copy = { ...env };

    parseSeedConfig(env);

    expect(env).toEqual(copy);
  });
});

describe('parseSeedConfig: the production guard', () => {
  const productionLike: [string, string | undefined][] = [
    ['production', 'production'],
    ['an unset NODE_ENV', undefined],
    ['an empty NODE_ENV', ''],
    ['an unknown NODE_ENV', 'staging'],
    ['a wrongly cased NODE_ENV', 'Development'],
  ];

  describe.each(productionLike)('%s', (_label, nodeEnv) => {
    it('refuses to seed by default', () => {
      expect(messageOf(devEnv({ NODE_ENV: nodeEnv }))).toContain(
        'Seeding is disabled in production',
      );
    });

    it('refuses with the explicit flag set to "false" or empty', () => {
      expect(
        messageOf(devEnv({ NODE_ENV: nodeEnv, SEED_ALLOW_PRODUCTION_ADMIN: 'false' })),
      ).toContain('Seeding is disabled in production');
      expect(messageOf(devEnv({ NODE_ENV: nodeEnv, SEED_ALLOW_PRODUCTION_ADMIN: '' }))).toContain(
        'Seeding is disabled in production',
      );
    });

    it('creates only the admin when SEED_ALLOW_PRODUCTION_ADMIN=true', () => {
      const config = parseSeedConfig(
        devEnv({ NODE_ENV: nodeEnv, SEED_ALLOW_PRODUCTION_ADMIN: 'true' }),
      );

      expect(config.demo).toBe(false);
      expect(config.admin.email).toBe('admin@example.com');
    });

    it('never allows demo data, with or without the admin permission', () => {
      expect(messageOf(devEnv({ NODE_ENV: nodeEnv, SEED_DEMO: 'true' }))).toContain(
        'SEED_DEMO=true is never allowed in production',
      );
      expect(
        messageOf(
          devEnv({ NODE_ENV: nodeEnv, SEED_DEMO: 'true', SEED_ALLOW_PRODUCTION_ADMIN: 'true' }),
        ),
      ).toContain('SEED_DEMO=true is never allowed in production');
    });
  });

  it('refuses before it looks at the admin credentials', () => {
    const message = messageOf({ NODE_ENV: 'production' });

    expect(message).toContain('Seeding is disabled in production');
    expect(message).not.toContain('SEED_ADMIN_EMAIL');
  });

  it('is not weakened by the permission flag outside production', () => {
    // The flag only matters in production; in development it changes nothing.
    expect(parseSeedConfig(devEnv({ SEED_ALLOW_PRODUCTION_ADMIN: 'true' })).demo).toBe(false);
  });
});

describe('parseSeedConfig: flags are strict', () => {
  it.each(['TRUE', 'True', '1', 'yes', 'on', ' true'])('rejects SEED_DEMO=%p', (value) => {
    expect(messageOf(devEnv({ SEED_DEMO: value }))).toContain(
      'SEED_DEMO must be "true" or "false"',
    );
  });

  it.each(['TRUE', '1', 'yes'])('rejects SEED_ALLOW_PRODUCTION_ADMIN=%p', (value) => {
    expect(messageOf(devEnv({ SEED_ALLOW_PRODUCTION_ADMIN: value }))).toContain(
      'SEED_ALLOW_PRODUCTION_ADMIN must be "true" or "false"',
    );
  });

  it('a mistyped SEED_DEMO in production is an error, not a silent "false"', () => {
    expect(() => parseSeedConfig(devEnv({ NODE_ENV: 'production', SEED_DEMO: 'TRUE' }))).toThrow(
      SeedConfigError,
    );
  });
});

describe('parseSeedConfig: admin credentials', () => {
  it('requires the email and the password', () => {
    const message = messageOf({ NODE_ENV: 'development' });

    expect(message).toContain('SEED_ADMIN_EMAIL is required');
    expect(message).toContain('SEED_ADMIN_PASSWORD is required');
  });

  it.each(['not-an-email', 'a@b', '@example.com', 'two@@example.com', 'sp ace@example.com'])(
    'rejects the email %p',
    (email) => {
      expect(messageOf(devEnv({ SEED_ADMIN_EMAIL: email }))).toContain(
        'SEED_ADMIN_EMAIL must be a valid email address',
      );
    },
  );

  it('rejects a whitespace-only email as missing', () => {
    expect(messageOf(devEnv({ SEED_ADMIN_EMAIL: '   ' }))).toContain(
      'SEED_ADMIN_EMAIL is required',
    );
  });

  it('enforces the password length boundaries (8 characters minimum)', () => {
    expect(messageOf(devEnv({ SEED_ADMIN_PASSWORD: '1234567' }))).toContain(
      'at least 8 characters',
    );
    expect(parseSeedConfig(devEnv({ SEED_ADMIN_PASSWORD: '12345678' })).admin.password).toBe(
      '12345678',
    );
  });

  it('rejects a blank password', () => {
    expect(messageOf(devEnv({ SEED_ADMIN_PASSWORD: '          ' }))).toContain('must not be blank');
  });

  it('enforces the bcrypt limit of 72 bytes, not 72 characters', () => {
    expect(
      parseSeedConfig(devEnv({ SEED_ADMIN_PASSWORD: 'a'.repeat(72) })).admin.password,
    ).toHaveLength(72);
    expect(messageOf(devEnv({ SEED_ADMIN_PASSWORD: 'a'.repeat(73) }))).toContain(
      'at most 72 bytes',
    );
    // 36 two-byte characters are 72 bytes: fine. 37 are 74 bytes: too long although only 37 characters.
    expect(
      parseSeedConfig(devEnv({ SEED_ADMIN_PASSWORD: 'é'.repeat(36) })).admin.password,
    ).toHaveLength(36);
    expect(messageOf(devEnv({ SEED_ADMIN_PASSWORD: 'é'.repeat(37) }))).toContain(
      'at most 72 bytes',
    );
  });

  it('enforces the name length (2-50 characters)', () => {
    expect(messageOf(devEnv({ SEED_ADMIN_NAME: 'A' }))).toContain('SEED_ADMIN_NAME must be 2-50');
    expect(messageOf(devEnv({ SEED_ADMIN_NAME: 'A'.repeat(51) }))).toContain(
      'SEED_ADMIN_NAME must be 2-50',
    );
    expect(parseSeedConfig(devEnv({ SEED_ADMIN_NAME: 'Al' })).admin.name).toBe('Al');
  });

  it('reports every problem at once', () => {
    const message = messageOf(
      devEnv({ SEED_ADMIN_EMAIL: 'nope', SEED_ADMIN_PASSWORD: 'short', SEED_ADMIN_NAME: 'X' }),
    );

    expect(message).toContain('SEED_ADMIN_EMAIL');
    expect(message).toContain('SEED_ADMIN_PASSWORD');
    expect(message).toContain('SEED_ADMIN_NAME');
  });

  it('never puts the password in an error message', () => {
    // A valid password next to an invalid email: the error is about the email only.
    const secret = 'a-valid-p@ss';
    const message = messageOf(devEnv({ SEED_ADMIN_PASSWORD: secret, SEED_ADMIN_EMAIL: 'broken' }));

    expect(message).not.toContain(secret);

    const tooLong = 'x'.repeat(80);
    expect(messageOf(devEnv({ SEED_ADMIN_PASSWORD: tooLong }))).not.toContain(tooLong);
  });
});
