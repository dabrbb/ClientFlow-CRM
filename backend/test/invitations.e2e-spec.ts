import { Role } from '@prisma/client';
import request from 'supertest';
import { Actor, createAccount, createActor, idsOf } from './support/actors';
import { E2eApp, startE2eApp } from './support/e2e-app';

const DAY = 24 * 60 * 60 * 1000;
const EMAIL = 'anna@example.com';
const PERSON = { name: 'Anna', password: 'secret123' };

interface Created {
  id: number;
  token: string;
}

describe('Invitations (e2e)', () => {
  let e2e: E2eApp;
  let admin: Actor;

  beforeAll(async () => {
    e2e = await startE2eApp();
  });

  beforeEach(async () => {
    await e2e.reset();
    admin = await createActor(e2e, 'Admin', Role.ADMIN);
  });

  afterAll(() => e2e?.close());

  const http = () => request(e2e.app.getHttpServer());
  const invite = async (body: object = { email: EMAIL }, by = admin) =>
    (await by.post('/invitations', body).expect(201)).body as Created;
  const check = (token: string) => http().post('/auth/invitation/check').send({ token });
  const accept = (token: string, person: object = PERSON) =>
    http()
      .post('/auth/invitation/accept')
      .send({ token, ...person });
  const login = (email = EMAIL) =>
    http().post('/auth/login').send({ email, password: PERSON.password });
  const users = () => e2e.prisma.user.count({ where: { email: EMAIL } });

  it('cannot be accepted from the page of another site', async () => {
    const { token } = await invite();

    await accept(token).set('Origin', 'http://evil.example.com').expect(403);
    expect(await users()).toBe(0);
    await accept(token).expect(201);
  });

  it('goes from the invitation to a signed-in manager', async () => {
    const { token } = await invite({ email: 'Anna@Example.com' });

    const info = await check(token).expect(200);
    expect(info.body).toMatchObject({ email: EMAIL, role: 'MANAGER' });

    const accepted = await accept(token).expect(201);
    expect(accepted.body).toMatchObject({ user: { name: 'Anna', email: EMAIL, role: 'MANAGER' } });
    expect(Object.keys(accepted.body as object).sort()).toEqual(['accessToken', 'user']);
    expect(accepted.get('Set-Cookie')?.[0]).toMatch(/^cf_refresh=.+HttpOnly/);
    const { accessToken } = accepted.body as { accessToken: string };
    await http().get('/users/me').set('Authorization', `Bearer ${accessToken}`).expect(200);
    await login().expect(200);

    const stored = await e2e.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('gives the role of the invitation; the person cannot choose it', async () => {
    const { token } = await invite({ email: EMAIL, role: 'ADMIN' });

    await accept(token, { ...PERSON, role: 'ADMIN' }).expect(400);
    await accept(token, { ...PERSON, email: 'other@example.com' }).expect(400);
    const accepted = await accept(token).expect(201);

    expect(accepted.body).toMatchObject({ user: { role: 'ADMIN' } });
  });

  it('keeps the secret out of the database, the list and the activity log', async () => {
    const { token } = await invite();

    const [row] = await e2e.prisma.invitation.findMany();
    const list = await admin.get('/invitations').expect(200);
    const log = await e2e.prisma.activityLog.findMany();

    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeGreaterThan(7 * DAY - 60_000);
    expect(list.body).toMatchObject([{ email: EMAIL, createdBy: { name: 'Admin' } }]);
    expect(log).toMatchObject([{ action: 'CREATE', entity: 'Invitation', entityId: row.id }]);
    expect(JSON.stringify([row, list.body, log])).not.toContain(token);
    expect(JSON.stringify(list.body)).not.toContain(row.tokenHash);
    expect(JSON.stringify(log)).not.toContain(EMAIL);
  });

  describe('a link that does not work', () => {
    const refused = async (token: string) => {
      const answers = [await check(token).expect(404), await accept(token).expect(404)];
      await expect(users()).resolves.toBe(0);
      return answers.map(({ body }) => (body as { message: string }).message);
    };

    it('says the same whatever the reason is', async () => {
      const wrong = await refused('no-such-link');

      const revoked = await invite();
      await admin.delete(`/invitations/${revoked.id}`).expect(204);
      const afterRevoke = await refused(revoked.token);

      const expired = await invite();
      await e2e.prisma.invitation.update({
        where: { id: expired.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const afterExpiry = await refused(expired.token);

      expect(new Set([...wrong, ...afterRevoke, ...afterExpiry]).size).toBe(1);
    });

    it('is the earlier one when the same person is invited again', async () => {
      const first = await invite();
      const second = await invite({ email: 'ANNA@example.com' });

      await refused(first.token);
      expect(idsOf((await admin.get('/invitations')).body)).toEqual([second.id]);
      await accept(second.token).expect(201);
    });

    it('is one of an admin who was disabled or is no longer an admin', async () => {
      const other = await createActor(e2e, 'Other', Role.ADMIN);
      const { token } = await invite({ email: EMAIL }, other);

      await admin.post(`/users/${other.id}/disable`).expect(200);
      await refused(token);
      await e2e.prisma.user.update({
        where: { id: other.id },
        data: { disabledAt: null, role: Role.MANAGER },
      });
      await refused(token);
      expect((await admin.get('/invitations')).body).toEqual([]);
    });
  });

  it('works once', async () => {
    const { id, token } = await invite();
    await accept(token).expect(201);

    await check(token).expect(404);
    await accept(token, { name: 'Boris', password: 'other-password' }).expect(404);
    await admin.delete(`/invitations/${id}`).expect(404);
    expect((await admin.get('/invitations')).body).toEqual([]);
    await login().expect(200);
  });

  // All of them see an open invitation first; only the row lock can stop the others.
  it('makes one account when a link is accepted several times at once', async () => {
    for (let round = 0; round < 3; round++) {
      const email = `person${round}@example.com`;
      const { token } = await invite({ email });

      const answers = await Promise.all([1, 2, 3, 4].map(() => accept(token)));

      expect(answers.map((answer) => answer.status).sort()).toEqual([201, 404, 404, 404]);
    }
  });

  it('is not used up when the email was taken meanwhile', async () => {
    const { id, token } = await invite();
    await createAccount(e2e, { ...PERSON, email: EMAIL });

    await accept(token).expect(409);

    const row = await e2e.prisma.invitation.findUniqueOrThrow({ where: { id } });
    expect(row.acceptedAt).toBeNull();
    await expect(users()).resolves.toBe(1);
  });

  it('is not for someone who has an account, disabled or not', async () => {
    const id = await createAccount(e2e, { ...PERSON, email: EMAIL });

    await admin.post('/invitations', { email: 'ANNA@example.com' }).expect(409);
    await admin.post(`/users/${id}/disable`).expect(200);
    await admin.post('/invitations', { email: EMAIL }).expect(409);
  });

  it('is for admins only', async () => {
    const boris = await createActor(e2e, 'Boris', Role.MANAGER);
    const { id } = await invite();

    await boris.post('/invitations', { email: 'x@example.com' }).expect(403);
    await boris.get('/invitations').expect(403);
    await boris.delete(`/invitations/${id}`).expect(403);
    await http().post('/invitations').send({ email: 'x@example.com' }).expect(401);
  });
});
