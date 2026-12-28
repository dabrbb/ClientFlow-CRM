import request from 'supertest';
import { E2eApp, startE2eApp } from './support/e2e-app';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

const ANNA = { name: 'Anna', email: 'anna@example.com', password: 'secret123' };

describe('Authentication (e2e)', () => {
  let e2e: E2eApp;

  beforeAll(async () => {
    e2e = await startE2eApp();
  });

  beforeEach(() => e2e.reset());

  // Undefined when the start itself failed; that error is the one to show.
  afterAll(() => e2e?.close());

  const http = () => request(e2e.app.getHttpServer());
  const register = (body: object = ANNA) => http().post('/auth/register').send(body);
  const login = (email = ANNA.email, password = ANNA.password) =>
    http().post('/auth/login').send({ email, password });
  const refresh = (token: string) =>
    http().post('/auth/refresh').set('Authorization', `Bearer ${token}`);
  const me = (token: string) => http().get('/users/me').set('Authorization', `Bearer ${token}`);
  const tokensOf = (response: { body: unknown }) => response.body as Tokens;

  it('GET / answers without a token', async () => {
    await http()
      .get('/')
      .expect(200)
      .expect(/"status":"ok"/);
  });

  describe('registration', () => {
    it('stores a manager with a hashed password and signs them in', async () => {
      const response = await register().expect(201);

      expect(response.body).toHaveProperty('user', {
        id: 1,
        name: 'Anna',
        email: 'anna@example.com',
        role: 'MANAGER',
      });
      await me(tokensOf(response).accessToken).expect(200);

      const stored = await e2e.prisma.user.findUniqueOrThrow({ where: { id: 1 } });
      expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/);
      expect(stored.hashedRefreshToken).toMatch(/^\$2[aby]\$/);
    });

    it('refuses an address that is taken, in any letter case', async () => {
      await register().expect(201);
      await register({ ...ANNA, email: 'ANNA@Example.com' }).expect(409);

      await expect(e2e.prisma.user.count()).resolves.toBe(1);
    });

    // All of them pass the "is it free" check; only the unique index can stop the others.
    it('lets one of several simultaneous registrations through', async () => {
      const responses = await Promise.all(
        ['anna@example.com', 'Anna@example.com', 'ANNA@EXAMPLE.COM', 'anna@Example.com'].map(
          (email) => register({ ...ANNA, email }),
        ),
      );

      expect(responses.map((response) => response.status).sort()).toEqual([201, 409, 409, 409]);
      await expect(e2e.prisma.user.count()).resolves.toBe(1);
    });

    it('the database itself refuses an address with capitals', async () => {
      await expect(
        e2e.prisma.user.create({ data: { name: 'X', email: 'X@example.com', passwordHash: 'x' } }),
      ).rejects.toThrow(/User_email_lowercase/);
    });
  });

  describe('sign-in', () => {
    beforeEach(() => register().expect(201));

    it('works with the address in any letter case', async () => {
      const response = await login('ANNA@example.COM').expect(200);

      const profile = await me(tokensOf(response).accessToken).expect(200);
      expect(profile.body).toMatchObject({ id: 1, email: 'anna@example.com' });
      expect(JSON.stringify(profile.body)).not.toMatch(/hash|\$2/i);
    });

    it('answers the same to a wrong password and to an unknown address', async () => {
      const wrong = await login(ANNA.email, 'not-the-password').expect(401);
      const unknown = await login('nobody@example.com').expect(401);

      expect((wrong.body as { message: string }).message).toBe(
        (unknown.body as { message: string }).message,
      );
    });
  });

  it('stops password guessing: even the right password waits', async () => {
    await register().expect(201);
    for (let i = 0; i < 10; i++) await login(ANNA.email, `guess-${i}`).expect(401);

    await login().expect(429).expect('Retry-After', /^\d+$/);
    await login('nobody@example.com').expect(401);
  });

  describe('the refresh session', () => {
    let first: Tokens;

    beforeEach(async () => {
      first = tokensOf(await register().expect(201));
    });

    it('replaces the refresh token on every use; the old one stops working', async () => {
      const second = tokensOf(await refresh(first.refreshToken).expect(200));

      await me(second.accessToken).expect(200);
      await refresh(first.refreshToken).expect(403);
      await refresh(second.refreshToken).expect(200);
    });

    it('ends when the same user signs in again', async () => {
      const other = tokensOf(await login().expect(200));

      await refresh(first.refreshToken).expect(403);
      await refresh(other.refreshToken).expect(200);
    });

    it('ends with sign-out', async () => {
      await http()
        .post('/auth/logout')
        .set('Authorization', `Bearer ${first.accessToken}`)
        .expect(200);

      await refresh(first.refreshToken).expect(403);
    });

    it('takes each token only where it belongs', async () => {
      await me(first.refreshToken).expect(401);
      await refresh(first.accessToken).expect(401);
    });

    it('answers 404 when the user no longer exists', async () => {
      await e2e.prisma.user.delete({ where: { id: 1 } });

      await refresh(first.refreshToken).expect(404);
    });
  });
});
