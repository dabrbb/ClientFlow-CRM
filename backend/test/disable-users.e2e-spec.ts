import { Role } from '@prisma/client';
import request from 'supertest';
import { createActor, createWorkspace, idsOf } from './support/actors';
import { E2eApp, startE2eApp } from './support/e2e-app';

const ZOE = { name: 'Zoe', email: 'zoe@example.com', password: 'secret123' };

describe('Disabling users (e2e)', () => {
  let e2e: E2eApp;

  beforeAll(async () => {
    e2e = await startE2eApp();
  });

  beforeEach(() => e2e.reset());

  afterAll(() => e2e?.close());

  const http = () => request(e2e.app.getHttpServer());
  const login = (password = ZOE.password) =>
    http().post('/auth/login').send({ email: ZOE.email, password });
  const withToken = (method: 'get' | 'post', path: string, token: string) =>
    http()[method](path).set('Authorization', `Bearer ${token}`);

  it('ends every way in at once, and enabling asks for a new sign-in', async () => {
    const admin = await createActor(e2e, 'Admin', Role.ADMIN);
    const registered = await http().post('/auth/register').send(ZOE).expect(201);
    const { accessToken, refreshToken, user } = registered.body as {
      accessToken: string;
      refreshToken: string;
      user: { id: number };
    };
    await withToken('get', '/users/me', accessToken).expect(200);

    await admin.post(`/users/${user.id}/disable`).expect(200);

    const stored = await e2e.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.hashedRefreshToken).toBeNull();

    await withToken('get', '/users/me', accessToken).expect(401);
    await withToken('post', '/auth/refresh', refreshToken).expect(403);
    await login().expect(403);
    await login('wrong').expect(401);

    await admin.post(`/users/${user.id}/enable`).expect(200);

    await withToken('post', '/auth/refresh', refreshToken).expect(403);
    await login().expect(200);
  });

  it('takes a new role from the database, not from the token', async () => {
    const boris = await createActor(e2e, 'Boris', Role.MANAGER);
    await boris.get('/users').expect(403);

    await e2e.prisma.user.update({ where: { id: boris.id }, data: { role: Role.ADMIN } });

    await boris.get('/users').expect(200);
  });

  it('refuses the token of a user who no longer exists', async () => {
    const boris = await createActor(e2e, 'Boris', Role.MANAGER);
    await e2e.prisma.user.delete({ where: { id: boris.id } });

    await boris.get('/clients').expect(401);
  });

  it('keeps the work of the user, and gives them nothing new', async () => {
    const { admin, anna, boris, clientId, dealId, taskId } = await createWorkspace(e2e);

    await admin.post(`/users/${anna.id}/disable`).expect(200);

    const managers = await admin.get(`/clients/${clientId}/managers`).expect(200);
    expect(managers.body).toMatchObject([{ id: anna.id, disabled: true }]);
    await admin.get(`/tasks/${taskId}`).expect(200);
    expect(idsOf((await admin.get('/users/colleagues')).body)).not.toContain(anna.id);
    await admin.post('/tasks', { title: 'New', dealId, assigneeId: anna.id }).expect(400);
    await admin.post('/tasks', { title: 'New', assigneeId: anna.id }).expect(400);

    // An admin hands everything over with the usual routes.
    await admin.post(`/clients/${clientId}/managers`, { userId: boris.id }).expect(201);
    await admin.patch(`/tasks/${taskId}`, { assigneeId: boris.id }).expect(200);
    await admin.delete(`/clients/${clientId}/managers/${anna.id}`).expect(204);
    await admin.post(`/clients/${clientId}/managers`, { userId: anna.id }).expect(409);
  });

  it('is for admins, and answers 404 and 409 when there is nothing to do', async () => {
    const admin = await createActor(e2e, 'Admin', Role.ADMIN);
    const boris = await createActor(e2e, 'Boris', Role.MANAGER);

    await boris.post(`/users/${admin.id}/disable`).expect(403);
    await admin.post(`/users/${admin.id}/disable`).expect(409);
    await admin.post('/users/999999/disable').expect(404);
    await admin.post(`/users/${boris.id}/enable`).expect(409);
    await admin.post(`/users/${boris.id}/disable`).expect(200);
    await admin.post(`/users/${boris.id}/disable`).expect(409);

    const log = await e2e.prisma.activityLog.findMany();
    expect(log).toMatchObject([
      { userId: admin.id, action: 'DISABLE', entity: 'User', entityId: boris.id, details: null },
    ]);
  });

  // Without the lock both would succeed and nobody could manage the CRM any more.
  it('leaves one admin when two disable each other at the same moment', async () => {
    for (let round = 0; round < 10; round++) {
      await e2e.reset();
      const a = await createActor(e2e, 'Ada', Role.ADMIN);
      const b = await createActor(e2e, 'Bea', Role.ADMIN);

      const answers = await Promise.all([
        a.post(`/users/${b.id}/disable`),
        b.post(`/users/${a.id}/disable`),
      ]);

      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 401]);
      await expect(
        e2e.prisma.user.count({ where: { role: Role.ADMIN, disabledAt: null } }),
      ).resolves.toBe(1);
    }
  });
});
