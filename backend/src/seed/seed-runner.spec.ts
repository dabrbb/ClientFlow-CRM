import { Prisma, Role } from '@prisma/client';
import { SeedEnv } from './seed-config';
import { DEMO_CLIENT_EMAILS } from './seed-demo-plan';
import { runSeed, SeedConnection, SeedDeps } from './seed-runner';

const DB_PASSWORD = 'db-p4ss-should-never-leak';
const ADMIN_PASSWORD = 'admin-p4ss-should-never-leak';
const DATABASE_URL = `postgresql://clientflow:${DB_PASSWORD}@db:5432/clientflow`;

function validEnv(overrides: SeedEnv = {}): SeedEnv {
  return {
    NODE_ENV: 'development',
    DATABASE_URL,
    SEED_ADMIN_EMAIL: 'admin@example.com',
    SEED_ADMIN_PASSWORD: ADMIN_PASSWORD,
    ...overrides,
  };
}

describe('runSeed', () => {
  type RoleRow = { id: number; role: Role };

  const findUnique = jest.fn<Promise<RoleRow | null>, [unknown]>();
  const create = jest.fn<Promise<unknown>, [unknown]>();
  // Only used when SEED_DEMO=true: the demo's reads and creates.
  const findFirst = jest.fn<Promise<{ id: number } | null>, [unknown]>();
  const findMany = jest.fn<Promise<{ id: number }[]>, [unknown]>();
  const clientFindMany = jest.fn<Promise<{ email: string }[]>, [unknown]>();
  const clientCreate = jest.fn<Promise<unknown>, [Prisma.ClientCreateArgs]>();
  const taskFindFirst = jest.fn<Promise<{ id: number } | null>, [unknown]>();
  const taskCreate = jest.fn<Promise<unknown>, [unknown]>();
  const close = jest.fn<Promise<void>, []>();
  const connect = jest.fn<SeedConnection, [string]>();
  const log = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const deps: SeedDeps = { connect, log };

  function allLogs(): string {
    return JSON.stringify([log.info.mock.calls, log.warn.mock.calls, log.error.mock.calls]);
  }

  beforeEach(() => {
    jest.resetAllMocks();
    findUnique.mockResolvedValue(null);
    create.mockResolvedValue({ id: 1 });
    close.mockResolvedValue(undefined);
    findFirst.mockResolvedValue(null);
    findMany.mockResolvedValue([]);
    clientFindMany.mockResolvedValue([]);
    clientCreate.mockResolvedValue({ id: 1 });
    taskFindFirst.mockResolvedValue(null);
    taskCreate.mockResolvedValue({ id: 1 });
    connect.mockReturnValue({
      prisma: {
        user: { findUnique, create, findFirst, findMany },
        client: { findMany: clientFindMany, create: clientCreate },
        task: { findFirst: taskFindFirst, create: taskCreate },
      } as unknown as SeedConnection['prisma'],
      close,
    });
  });

  describe('refused runs never open a connection', () => {
    it.each([
      ['production without the permission', validEnv({ NODE_ENV: 'production' })],
      ['an unset NODE_ENV', validEnv({ NODE_ENV: undefined })],
      [
        'demo data in production with the admin permission',
        validEnv({
          NODE_ENV: 'production',
          SEED_DEMO: 'true',
          SEED_ALLOW_PRODUCTION_ADMIN: 'true',
        }),
      ],
      ['an invalid email', validEnv({ SEED_ADMIN_EMAIL: 'nope' })],
      ['a missing password', validEnv({ SEED_ADMIN_PASSWORD: undefined })],
      ['a missing DATABASE_URL', validEnv({ DATABASE_URL: undefined })],
      ['a non-PostgreSQL DATABASE_URL', validEnv({ DATABASE_URL: 'mysql://u:secret@h/db' })],
    ])('%s: exit code 1, no connect, no write', async (_label, env) => {
      const code = await runSeed(env, deps);

      expect(code).toBe(1);
      expect(connect).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
      expect(findUnique).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
      expect(log.error).toHaveBeenCalledTimes(1);
    });

    it('does not print the DATABASE_URL when it is invalid', async () => {
      await runSeed(validEnv({ DATABASE_URL: 'mysql://u:secret-pass@h/db' }), deps);

      expect(allLogs()).not.toContain('secret-pass');
    });
  });

  describe('a successful run', () => {
    it('creates the admin, exits 0 and closes the connection once', async () => {
      const code = await runSeed(validEnv(), deps);

      expect(code).toBe(0);
      expect(create).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(1);
      expect(log.info).toHaveBeenCalledWith('Admin admin@example.com: created');
    });

    it('exits 0 and writes nothing when the user already exists', async () => {
      findUnique.mockResolvedValue({ id: 7, role: Role.MANAGER });

      const code = await runSeed(validEnv(), deps);

      expect(code).toBe(0);
      expect(create).not.toHaveBeenCalled();
      expect(close).toHaveBeenCalledTimes(1);
      expect(log.info).toHaveBeenCalledWith(
        'Admin admin@example.com: already exists (role MANAGER), left unchanged',
      );
    });

    it('works in production only with the explicit permission, and only for the admin', async () => {
      const code = await runSeed(
        validEnv({ NODE_ENV: 'production', SEED_ALLOW_PRODUCTION_ADMIN: 'true' }),
        deps,
      );

      expect(code).toBe(0);
      expect(create).toHaveBeenCalledTimes(1);
      expect(log.warn).not.toHaveBeenCalled();
    });

    it('does not touch the demo at all unless SEED_DEMO=true', async () => {
      await runSeed(validEnv(), deps);

      expect(clientFindMany).not.toHaveBeenCalled();
      expect(clientCreate).not.toHaveBeenCalled();
      expect(taskCreate).not.toHaveBeenCalled();
      expect(findMany).not.toHaveBeenCalled();
    });

    it('logs the target as host:port/database and no credentials', async () => {
      await runSeed(validEnv(), deps);

      expect(log.info).toHaveBeenCalledWith('Database: db:5432/clientflow');
      expect(allLogs()).not.toContain(DB_PASSWORD);
      expect(allLogs()).not.toContain(ADMIN_PASSWORD);
      expect(allLogs()).not.toContain('postgresql://');
    });
  });

  describe('SEED_DEMO=true outside production', () => {
    // The admin does not exist yet, so ensureAdmin creates it; afterwards the demo finds it.
    function adminExistsAfterCreation() {
      let created = false;
      create.mockImplementation(() => {
        created = true;

        return Promise.resolve({ id: 1 });
      });
      findUnique.mockImplementation(() =>
        Promise.resolve(created ? { id: 1, role: Role.ADMIN } : null),
      );
    }

    beforeEach(() => {
      adminExistsAfterCreation();
    });

    it('creates the admin first, then the demo, and exits 0', async () => {
      findMany.mockResolvedValue([{ id: 2 }, { id: 3 }, { id: 4 }]);

      const code = await runSeed(validEnv({ SEED_DEMO: 'true' }), deps);

      expect(code).toBe(0);
      expect(create).toHaveBeenCalledTimes(1);
      expect(clientCreate).toHaveBeenCalledTimes(8);
      expect(taskCreate).toHaveBeenCalledTimes(5);
      expect(close).toHaveBeenCalledTimes(1);
      expect(log.info).toHaveBeenCalledWith('Demo data: 3 manager(s) used');
      expect(log.info).toHaveBeenCalledWith(
        expect.stringContaining('Demo clients: 8 created, 0 already present'),
      );
      expect(log.info).toHaveBeenCalledWith(
        'Demo records created: 11 deals, 6 deal tasks, 8 notes, 6 manager links',
      );
      expect(log.info).toHaveBeenCalledWith('Demo personal tasks: 5 created, 0 already present');
      expect(log.warn).not.toHaveBeenCalled();
    });

    it('warns that the demo is reduced when there are no managers', async () => {
      const code = await runSeed(validEnv({ SEED_DEMO: 'true' }), deps);

      expect(code).toBe(0);
      expect(clientCreate).toHaveBeenCalledTimes(8);
      expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('no MANAGER users found'));
      expect(log.info).toHaveBeenCalledWith(
        'Demo records created: 11 deals, 0 deal tasks, 7 notes, 0 manager links',
      );
    });

    it('is a no-op when every demo client is already there', async () => {
      clientFindMany.mockResolvedValue(DEMO_CLIENT_EMAILS.map((email) => ({ email })));
      taskFindFirst.mockResolvedValue({ id: 5 });

      const code = await runSeed(validEnv({ SEED_DEMO: 'true' }), deps);

      expect(code).toBe(0);
      expect(clientCreate).not.toHaveBeenCalled();
      expect(taskCreate).not.toHaveBeenCalled();
      expect(log.info).toHaveBeenCalledWith(
        expect.stringContaining('Demo clients: 0 created, 8 already present'),
      );
    });

    it('a demo failure exits 1, still closes the connection and keeps the created admin', async () => {
      clientCreate.mockRejectedValue(new Error('disk full'));

      const code = await runSeed(validEnv({ SEED_DEMO: 'true' }), deps);

      expect(code).toBe(1);
      expect(create).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(1);
      expect(log.error).toHaveBeenCalledWith('Seed failed: disk full');
    });

    it('stops with a clear error when the demo has no admin to use', async () => {
      // The configured e-mail belongs to a MANAGER and no other admin exists.
      create.mockReset();
      findUnique.mockReset();
      findUnique.mockResolvedValue({ id: 9, role: Role.MANAGER });
      findFirst.mockResolvedValue(null);

      const code = await runSeed(validEnv({ SEED_DEMO: 'true' }), deps);

      expect(code).toBe(1);
      expect(create).not.toHaveBeenCalled();
      expect(clientCreate).not.toHaveBeenCalled();
      expect(log.error).toHaveBeenCalledWith(expect.stringContaining('needs an ADMIN user'));
      expect(close).toHaveBeenCalledTimes(1);
    });

    it('redacts credentials from a demo failure message', async () => {
      clientCreate.mockRejectedValue(new Error(`failed on ${DATABASE_URL}`));

      await runSeed(validEnv({ SEED_DEMO: 'true' }), deps);

      expect(allLogs()).not.toContain(DB_PASSWORD);
    });
  });

  describe('failures still close the connection and never leak credentials', () => {
    it('closes the connection when the lookup fails, and exits 1', async () => {
      findUnique.mockRejectedValue(new Error('connection refused'));

      const code = await runSeed(validEnv(), deps);

      expect(code).toBe(1);
      expect(close).toHaveBeenCalledTimes(1);
      expect(create).not.toHaveBeenCalled();
      expect(log.error).toHaveBeenCalledWith('Seed failed: connection refused');
    });

    it('closes the connection when the insert fails', async () => {
      create.mockRejectedValue(new Error('disk full'));

      const code = await runSeed(validEnv(), deps);

      expect(code).toBe(1);
      expect(close).toHaveBeenCalledTimes(1);
    });

    it('redacts the DATABASE_URL and both passwords from a library error message', async () => {
      findUnique.mockRejectedValue(
        new Error(
          `connect failed for ${DATABASE_URL}: password ${DB_PASSWORD} rejected (admin ${ADMIN_PASSWORD})`,
        ),
      );

      await runSeed(validEnv(), deps);

      expect(allLogs()).not.toContain(DB_PASSWORD);
      expect(allLogs()).not.toContain(ADMIN_PASSWORD);
      expect(allLogs()).not.toContain('postgresql://clientflow');
      expect(log.error).toHaveBeenCalledWith(expect.stringContaining('***'));
    });

    it('does not open anything to close when connect itself throws', async () => {
      connect.mockImplementation(() => {
        throw new Error(`cannot create client for ${DATABASE_URL}`);
      });

      const code = await runSeed(validEnv(), deps);

      expect(code).toBe(1);
      expect(close).not.toHaveBeenCalled();
      expect(allLogs()).not.toContain(DB_PASSWORD);
    });

    it('a failing close is reported (redacted) but does not change a successful result', async () => {
      close.mockRejectedValue(new Error(`pool.end failed at ${DATABASE_URL}`));

      const code = await runSeed(validEnv(), deps);

      expect(code).toBe(0);
      expect(create).toHaveBeenCalledTimes(1);
      expect(log.warn).toHaveBeenCalledWith(
        expect.stringContaining('Closing the database connection failed'),
      );
      expect(allLogs()).not.toContain(DB_PASSWORD);
    });

    it('a failing close does not hide the original failure', async () => {
      findUnique.mockRejectedValue(new Error('first problem'));
      close.mockRejectedValue(new Error('second problem'));

      const code = await runSeed(validEnv(), deps);

      expect(code).toBe(1);
      expect(log.error).toHaveBeenCalledWith('Seed failed: first problem');
      expect(log.warn).toHaveBeenCalledTimes(1);
    });
  });
});
