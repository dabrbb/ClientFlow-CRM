// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { setupTrustProxy } from 'src/config/trust-proxy';
import { PrismaService } from 'src/prisma/prisma.service';
import { LOGIN_PER_EMAIL, LOGIN_PER_IP, ACCEPT_PER_IP } from './rate-limits';

// The real AppModule without a database. The requests have no password or name, so they end in a
// 400 without hashing anything; they are counted all the same, because the limit comes first.
describe('Rate limits of /auth', () => {
  let app: INestApplication<App>;

  const start = async (proxyHops?: string) => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    app.useLogger(false);
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    setupTrustProxy(app, proxyHops ?? '0');
    await app.init();
  };

  const post = (path: string, body: object, forwardedFor?: string) => {
    const call = request(app.getHttpServer()).post(path);
    if (forwardedFor) void call.set('X-Forwarded-For', forwardedFor);
    return call.send(body);
  };
  const login = (email?: unknown, forwardedFor?: string) =>
    post('/auth/login', { email }, forwardedFor);
  const repeat = async (times: number, send: (i: number) => request.Test) => {
    for (let i = 0; i < times; i++) await send(i).expect(400);
  };

  beforeEach(() => start());

  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('refuses one more sign-in with the same email, in the shape of every error', async () => {
    await repeat(LOGIN_PER_EMAIL.limit, () => login('anna@example.com'));

    const response = await login('anna@example.com').expect(429);

    expect(response.body).toEqual({
      statusCode: 429,
      error: 'Too Many Requests',
      message: 'Too many attempts. Try again in 5 minutes',
      path: '/auth/login',
      timestamp: expect.any(String) as string,
    });
    expect(response.headers['retry-after']).toBe('300');
    await login('boris@example.com').expect(400);
  });

  it('counts an email in any letter case as one', async () => {
    await repeat(LOGIN_PER_EMAIL.limit, (i) =>
      login(i % 2 ? 'Anna@Example.com' : 'anna@example.com'),
    );

    await login('ANNA@EXAMPLE.COM').expect(429);
  });

  it('opens again when the time is over, however often it was tried meanwhile', async () => {
    const started = Date.now();
    const now = jest.spyOn(Date, 'now').mockReturnValue(started);
    await repeat(LOGIN_PER_EMAIL.limit, () => login('anna@example.com'));
    await login('anna@example.com').expect(429);

    now.mockReturnValue(started + LOGIN_PER_EMAIL.ttl - 30_000);
    const late = await login('anna@example.com').expect(429);
    expect(late.headers['retry-after']).toBe('30');
    expect(late.body).toHaveProperty('message', 'Too many attempts. Try again in 1 minute');

    now.mockReturnValue(started + LOGIN_PER_EMAIL.ttl + 1);
    await login('anna@example.com').expect(400);
  });

  it('limits an address that tries many emails, and only on this route', async () => {
    await repeat(LOGIN_PER_IP.limit, (i) => login(`user${i}@example.com`));

    await login('anna@example.com').expect(429);
    await post('/auth/invitation/accept', {}).expect(400);
    await post('/auth/refresh', {}).expect(401);
    await post('/auth/logout', {}).expect(401);
  });

  it('counts requests without a usable email for the address', async () => {
    const values = [undefined, null, 5, ['anna@example.com'], { a: 1 }];
    await repeat(LOGIN_PER_IP.limit, (i) => login(values[i % values.length]));

    await login('anna@example.com').expect(429);
  });

  it('limits accepting invitations by address', async () => {
    await repeat(ACCEPT_PER_IP.limit, (i) =>
      post('/auth/invitation/accept', { email: `user${i}@example.com` }),
    );

    const response = await post('/auth/invitation/accept', { email: 'new@example.com' }).expect(
      429,
    );
    expect(response.headers['retry-after']).toBe('3600');
    await login('anna@example.com').expect(400);
  });

  it('does not limit accepting invitations by email', async () => {
    await repeat(LOGIN_PER_EMAIL.limit + 1, () =>
      post('/auth/invitation/accept', { email: 'anna@example.com' }),
    );
  });

  it('never limits the refresh of a session', async () => {
    for (let i = 0; i < LOGIN_PER_IP.limit + 5; i++) await post('/auth/refresh', {}).expect(401);
  });

  describe('X-Forwarded-For', () => {
    const accept = (forwardedFor: string) => post('/auth/invitation/accept', {}, forwardedFor);

    it('is ignored without a proxy, so it cannot be used to get around the limit', async () => {
      await repeat(ACCEPT_PER_IP.limit, (i) => accept(`203.0.113.${i}`));

      await accept('203.0.113.200').expect(429);
    });

    it('names the visitor behind one proxy; what the visitor added to it does not count', async () => {
      await app.close();
      await start('1');
      await repeat(ACCEPT_PER_IP.limit, (i) => accept(`198.51.100.${i}, 203.0.113.1`));

      await accept('198.51.100.99, 203.0.113.1').expect(429);
      await accept('203.0.113.2').expect(400);
    });

    it('a blocked address does not use up the attempts of an email', async () => {
      await app.close();
      await start('1');
      await repeat(LOGIN_PER_IP.limit, (i) => login(`user${i}@example.com`, '203.0.113.1'));
      for (let i = 0; i < LOGIN_PER_EMAIL.limit + 1; i++) {
        await login('anna@example.com', '203.0.113.1').expect(429);
      }

      await login('anna@example.com', '203.0.113.2').expect(400);
    });
  });
});
