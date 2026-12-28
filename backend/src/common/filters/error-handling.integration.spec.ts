// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma, Role, User } from '@prisma/client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/prisma/prisma.service';

// The real AppModule with only PrismaService replaced, so the real APP_FILTER registration, the
// global ValidationPipe and the controllers' pipes all take part. The unit specs cover the filter
// and the pipe in isolation; this file proves they are wired and give one error shape.

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('raw prisma text: Unique constraint on (email)', {
    code,
    clientVersion: 'test',
    meta: { target: ['email'] },
  });

describe('Error handling through the real AppModule', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let managerToken: string;

  const prisma = {
    client: {
      create: jest.fn<Promise<unknown>, [Prisma.ClientCreateArgs]>(),
      findFirst: jest.fn<Promise<unknown>, [Prisma.ClientFindFirstArgs]>(),
      updateMany: jest.fn<Promise<Prisma.BatchPayload>, [Prisma.ClientUpdateManyArgs]>(),
    },
    deal: { findFirst: jest.fn<Promise<unknown>, [Prisma.DealFindFirstArgs]>() },
    task: { findFirst: jest.fn<Promise<unknown>, [Prisma.TaskFindFirstArgs]>() },
    user: {
      findUnique: jest.fn<Promise<User | null>, [Prisma.UserFindUniqueArgs]>(),
      // Only the token check reads this way.
      findFirst: jest.fn<Promise<unknown>, [Prisma.UserFindFirstArgs]>(),
      create: jest.fn<Promise<User>, [Prisma.UserCreateArgs]>(),
      update: jest.fn<Promise<User>, [Prisma.UserUpdateArgs]>(),
    },
    activityLog: {
      createMany: jest.fn<Promise<Prisma.BatchPayload>, [Prisma.ActivityLogCreateManyArgs]>(),
    },
  };

  let loggerError: jest.SpyInstance;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication<INestApplication<App>>();
    app.useLogger(false);
    // The same pipe as src/main.ts.
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();

    const jwt = app.get(JwtService, { strict: false });
    adminToken = await jwt.signAsync({ sub: 1, email: 'admin@example.com', role: Role.ADMIN });
    managerToken = await jwt.signAsync({ sub: 2, email: 'm@example.com', role: Role.MANAGER });
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.user.findFirst.mockImplementation(({ where }) =>
      Promise.resolve({ email: 'x@example.com', role: where?.id === 1 ? 'ADMIN' : 'MANAGER' }),
    );
    prisma.activityLog.createMany.mockResolvedValue({ count: 1 });
    loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    loggerError.mockRestore();
  });

  const http = () => request(app.getHttpServer());
  const as = (token: string, req: request.Test) => req.set('Authorization', `Bearer ${token}`);

  const expectShape = (
    body: unknown,
    statusCode: number,
    path: string,
  ): Record<string, unknown> => {
    expect(body).toEqual({
      statusCode,
      error: expect.any(String) as string,
      message: expect.anything() as unknown,
      path,
      timestamp: expect.any(String) as string,
    });
    return body as Record<string, unknown>;
  };

  describe('one error shape for every status', () => {
    it('400 from validation keeps the list of messages', async () => {
      const res = await as(adminToken, http().post('/clients').send({ name: 'A' })).expect(400);

      const body = expectShape(res.body, 400, '/clients');
      expect(body.error).toBe('Bad Request');
      expect(Array.isArray(body.message)).toBe(true);
    });

    it('401 without a token', async () => {
      const res = await http().post('/clients').send({ name: 'Acme' }).expect(401);

      expect(expectShape(res.body, 401, '/clients').error).toBe('Unauthorized');
    });

    it('403 for a manager on an admin-only route', async () => {
      const res = await as(managerToken, http().post('/clients').send({ name: 'Acme' })).expect(
        403,
      );

      expect(expectShape(res.body, 403, '/clients').error).toBe('Forbidden');
    });

    it('404 for a missing record', async () => {
      prisma.client.findFirst.mockResolvedValue(null);

      const res = await as(adminToken, http().get('/clients/999')).expect(404);

      expect(expectShape(res.body, 404, '/clients/999').error).toBe('Not Found');
    });

    it('404 for a route that does not exist', async () => {
      const res = await http().get('/nope').expect(404);

      expectShape(res.body, 404, '/nope');
    });
  });

  describe('Prisma errors', () => {
    it('P2002 on create is a 409 and leaks nothing from the error', async () => {
      prisma.client.create.mockRejectedValue(prismaError('P2002'));

      const res = await as(adminToken, http().post('/clients').send({ name: 'Acme' })).expect(409);

      const body = expectShape(res.body, 409, '/clients');
      expect(body.error).toBe('Conflict');
      expect(JSON.stringify(body)).not.toMatch(/email|raw prisma|target/i);
      expect(prisma.activityLog.createMany).not.toHaveBeenCalled();
    });

    it('P2025 is a 404', async () => {
      prisma.client.create.mockRejectedValue(prismaError('P2025'));

      const res = await as(adminToken, http().post('/clients').send({ name: 'Acme' })).expect(404);

      expectShape(res.body, 404, '/clients');
    });
  });

  describe('unknown errors', () => {
    it('give a 500 with a generic message, and the details go only to the server log', async () => {
      prisma.client.create.mockRejectedValue(
        new Error('connect ECONNREFUSED 10.0.0.5:5432 password=secret'),
      );

      const res = await as(adminToken, http().post('/clients').send({ name: 'Acme' })).expect(500);

      const body = expectShape(res.body, 500, '/clients');
      expect(body).toMatchObject({
        error: 'Internal Server Error',
        message: 'Internal server error',
      });
      expect(JSON.stringify(body)).not.toMatch(/ECONNREFUSED|secret|10\.0\.0\.5/);
      expect(loggerError).toHaveBeenCalledTimes(1);
      expect(loggerError).toHaveBeenCalledWith(
        expect.stringContaining('500'),
        expect.stringContaining('ECONNREFUSED'),
      );
    });
  });

  // The body is parsed before the guards, so no token is needed to get these answers.
  describe('a body that cannot be read', () => {
    const JSON_TYPE = 'application/json';

    it.each<[string, number, Record<string, string>, string]>([
      ['larger than 100 KB', 413, {}, JSON.stringify({ name: 'x'.repeat(110 * 1024) })],
      ['an unknown charset', 415, { 'Content-Type': `${JSON_TYPE}; charset=foo` }, '{"a":1}'],
      ['an unknown compression', 415, { 'Content-Encoding': 'foo' }, '{"a":1}'],
      ['not really gzip', 400, { 'Content-Encoding': 'gzip' }, '{"a":1}'],
      ['a malformed content type', 400, { 'Content-Type': `${JSON_TYPE}; charset` }, '{"a":1}'],
    ])('%s is a %i and is not logged as a server error', async (_n, status, headers, body) => {
      const res = await http()
        .post('/auth/login')
        .set({ 'Content-Type': JSON_TYPE, ...headers })
        .send(body)
        .expect(status);

      expectShape(res.body, status, '/auth/login');
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(loggerError).not.toHaveBeenCalled();
    });
  });

  describe('two registrations of one email at the same time', () => {
    const user: User = {
      id: 10,
      email: 'new@example.com',
      name: 'New User',
      passwordHash: 'hash',
      hashedRefreshToken: null,
      disabledAt: null,
      role: Role.MANAGER,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    };

    it('gives one 201 and one 409, never a 500', async () => {
      // Both requests pass the "email is free" check; only the unique index stops the second.
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValueOnce(user).mockRejectedValueOnce(prismaError('P2002'));
      prisma.user.update.mockResolvedValue(user);

      const body = { name: 'New User', email: 'new@example.com', password: 'secret123' };
      const results = await Promise.all([
        http().post('/auth/register').send(body),
        http().post('/auth/register').send(body),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      const conflict = results.find((r) => r.status === 409);
      expect(conflict?.body).toMatchObject({ statusCode: 409, error: 'Conflict' });
      expect(JSON.stringify(conflict?.body)).not.toMatch(/raw prisma|target/i);
      expect(loggerError).not.toHaveBeenCalled();
    });
  });

  // Each of these used to reach the database, fail there and come back as a 500.
  describe('values the database cannot take', () => {
    const BIG = 2147483648;

    it.each<[string, 'get' | 'post' | 'delete', string, object | undefined]>([
      ['a path id', 'get', `/clients/${BIG}`, undefined],
      ['a claimed id', 'post', `/clients/${BIG}/claim`, undefined],
      ['the second path id', 'delete', `/clients/5/managers/${BIG}`, undefined],
      ['managerId', 'get', `/clients?managerId=${BIG}`, undefined],
      ['a page', 'get', '/clients?page=1000000000000000000', undefined],
      ['clientId of a deal', 'post', '/deals', { title: 'Deal', clientId: BIG }],
      ['dealId of a task', 'post', '/tasks', { title: 'Task', assigneeId: 1, dealId: BIG }],
      ['a null dealId', 'post', '/tasks', { title: 'Task', assigneeId: 1, dealId: null }],
      ['a null status', 'post', '/tasks', { title: 'Task', assigneeId: 1, status: null }],
      ['NUL in the search', 'get', '/clients?search=a%00b', undefined],
      ['NUL in a note', 'post', '/deals/5/notes', { content: 'a\0b' }],
      [
        'an impossible due date',
        'post',
        '/tasks',
        { title: 'T1', assigneeId: 1, dueDate: '2026-02-30' },
      ],
    ])('%s is a 400 and nothing is looked up', async (_n, method, url, body) => {
      const res = await as(adminToken, http()[method](url).send(body)).expect(400);

      expectShape(res.body, 400, url);
      expect(prisma.client.findFirst).not.toHaveBeenCalled();
      expect(prisma.deal.findFirst).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(loggerError).not.toHaveBeenCalled();
    });

    it.each([0, -1, 2147483647])('the unused id %s is still a 404', async (id) => {
      prisma.client.findFirst.mockResolvedValue(null);

      const res = await as(adminToken, http().get(`/clients/${id}`)).expect(404);

      expectShape(res.body, 404, `/clients/${id}`);
      expect(prisma.client.findFirst.mock.calls[0][0].where).toMatchObject({ id });
    });
  });

  describe('PATCH bodies', () => {
    const routes: [string, string][] = [
      ['clients', '/clients/5'],
      ['deals', '/deals/5'],
      ['tasks', '/tasks/5'],
    ];

    it.each(routes)(
      '%s: an empty object is a 400 and nothing is read or written',
      async (_n, url) => {
        const res = await as(adminToken, http().patch(url).send({})).expect(400);

        expectShape(res.body, 400, url);
        expect(res.body).toMatchObject({
          message: expect.stringContaining('at least one field') as string,
        });
        expect(prisma.client.findFirst).not.toHaveBeenCalled();
        expect(prisma.deal.findFirst).not.toHaveBeenCalled();
        expect(prisma.task.findFirst).not.toHaveBeenCalled();
        expect(prisma.client.updateMany).not.toHaveBeenCalled();
        expect(prisma.activityLog.createMany).not.toHaveBeenCalled();
      },
    );

    it.each(routes)('%s: an array body is a 400', async (_n, url) => {
      await as(adminToken, http().patch(url).send([])).expect(400);
      await as(
        adminToken,
        http()
          .patch(url)
          .send([{ title: 'x' }]),
      ).expect(400);
    });

    it.each(routes)('%s: a body that is not JSON is a 400', async (_n, url) => {
      await as(
        adminToken,
        http().patch(url).set('Content-Type', 'application/json').send('{broken'),
      ).expect(400);
    });

    it.each([
      ['client name', '/clients/5', { name: null }],
      ['client status', '/clients/5', { status: null }],
      ['deal title', '/deals/5', { title: null }],
      ['deal stage', '/deals/5', { stage: null }],
      ['task title', '/tasks/5', { title: null }],
      ['task status', '/tasks/5', { status: null }],
      ['task assigneeId', '/tasks/5', { assigneeId: null }],
      ['task status route', '/tasks/5/status', { status: null }],
    ])('%s: null is a 400, not a 500', async (_n, url, body) => {
      const res = await as(adminToken, http().patch(url).send(body)).expect(400);

      expectShape(res.body, 400, url);
      expect(prisma.activityLog.createMany).not.toHaveBeenCalled();
    });

    it('rejects an unknown field next to a valid one', async () => {
      await as(adminToken, http().patch('/clients/5').send({ name: 'Acme', userId: 1 })).expect(
        400,
      );
    });

    it('the pipe is also applied for a manager (same 400, not a 404 or 403)', async () => {
      await as(managerToken, http().patch('/clients/5').send({})).expect(400);
    });
  });
});
