import request, { type Response } from 'supertest';
import { createAccount } from './support/actors';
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
  const login = (email = ANNA.email, password = ANNA.password) =>
    http().post('/auth/login').send({ email, password });
  const refresh = (token: string) =>
    http().post('/auth/refresh').set('Cookie', `cf_refresh=${token}`);
  const me = (token: string) => http().get('/users/me').set('Authorization', `Bearer ${token}`);
  const cookieOf = (response: Response) => response.get('Set-Cookie')?.[0] ?? '';
  const tokensOf = (response: Response): Tokens => ({
    accessToken: (response.body as Tokens).accessToken,
    refreshToken: /^cf_refresh=([^;]*)/.exec(cookieOf(response))?.[1] ?? '',
  });

  it('GET / answers without a token', async () => {
    await http()
      .get('/')
      .expect(200)
      .expect(/"status":"ok"/);
  });

  it('has no open registration', async () => {
    await http().post('/auth/register').send(ANNA).expect(404);
  });

  it('the database itself refuses an address with capitals', async () => {
    await expect(createAccount(e2e, { ...ANNA, email: 'X@example.com' })).rejects.toThrow(
      /User_email_lowercase/,
    );
  });

  describe('sign-in', () => {
    beforeEach(() => createAccount(e2e, ANNA));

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
    await createAccount(e2e, ANNA);
    for (let i = 0; i < 10; i++) await login(ANNA.email, `guess-${i}`).expect(401);

    await login().expect(429).expect('Retry-After', /^\d+$/);
    await login('nobody@example.com').expect(401);
  });

  describe('the refresh session', () => {
    let first: Tokens;

    beforeEach(async () => {
      await createAccount(e2e, ANNA);
      first = tokensOf(await login().expect(200));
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

    describe('as a cookie', () => {
      const send = (route: 'refresh' | 'logout', setCookie: string) =>
        http().post(`/auth/${route}`).set('Cookie', setCookie.split(';')[0]);
      let cookie: string;

      beforeEach(async () => {
        cookie = cookieOf(await login().expect(200));
      });

      it('is closed to scripts, other sites and other routes, and lives as long as the token', () => {
        expect(cookie).toMatch(/^cf_refresh=[\w-]+\.[\w-]+\.[\w-]+; /);
        expect(cookie.split('; ').slice(1)).toEqual([
          'Path=/auth',
          expect.stringMatching(/^Expires=/),
          'HttpOnly',
          'Secure',
          'SameSite=Strict',
        ]);
        const expires = Date.parse(/Expires=([^;]+)/.exec(cookie)![1]);
        const week = 7 * 24 * 60 * 60 * 1000;
        expect(Math.abs(expires - Date.now() - week)).toBeLessThan(60_000);
      });

      it('is the only place of the refresh token: not in a body, not taken from a header', async () => {
        const signedIn = await login().expect(200);
        expect(Object.keys(signedIn.body as object)).toEqual(['accessToken']);

        const { refreshToken } = tokensOf(signedIn);
        await http()
          .post('/auth/refresh')
          .set('Authorization', `Bearer ${refreshToken}`)
          .expect(401);
        const refreshed = await refresh(refreshToken).expect(200);
        expect(Object.keys(refreshed.body as object)).toEqual(['accessToken']);
      });

      it('is enough to refresh, and is replaced each time', async () => {
        const response = await send('refresh', cookie).expect(200);
        const next = cookieOf(response);

        await me(tokensOf(response).accessToken).expect(200);
        const refused = await send('refresh', cookie).expect(403);
        expect(refused.get('Set-Cookie')).toBeUndefined();
        await send('refresh', next).expect(200);
      });

      it('is enough to sign out, also with an access token that no longer works', async () => {
        const response = await send('logout', cookie).auth('expired', { type: 'bearer' });

        expect(response.status).toBe(200);
        expect(cookieOf(response)).toMatch(/^cf_refresh=; Path=\/auth; Expires=Thu, 01 Jan 1970/);
        await send('refresh', cookie).expect(403);
      });

      it('an old one does not sign out the newer session', async () => {
        const newer = cookieOf(await login().expect(200));

        await send('logout', cookie).expect(200);
        await send('refresh', newer).expect(200);
      });

      it('is refused when another site makes the request', async () => {
        const foreign = 'http://evil.example.com';
        await send('refresh', cookie).set('Origin', foreign).expect(403);
        await send('logout', cookie).set('Origin', foreign).expect(403);
        const signIn = await login().set('Origin', foreign).expect(403);
        expect(signIn.get('Set-Cookie')).toBeUndefined();

        await send('refresh', cookie).expect(200);
      });

      it('does not open any other route', async () => {
        await http().get('/users/me').set('Cookie', cookie.split(';')[0]).expect(401);
      });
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
