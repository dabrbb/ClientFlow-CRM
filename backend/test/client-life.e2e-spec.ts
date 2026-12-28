import { createWorkspace, idOf, idsOf, Workspace } from './support/actors';
import { E2eApp, startE2eApp } from './support/e2e-app';

// Archiving, leaving a client, and the log of all that.
describe('The life of a client (e2e)', () => {
  let e2e: E2eApp;
  let work: Workspace;

  beforeAll(async () => {
    e2e = await startE2eApp();
  });

  beforeEach(async () => {
    await e2e.reset();
    work = await createWorkspace(e2e);
  });

  afterAll(() => e2e?.close());

  const log = async () =>
    (await e2e.prisma.activityLog.findMany({ orderBy: { id: 'asc' } })).map(
      ({ action, entity, entityId, userId, details }) => ({
        action,
        entity,
        entityId,
        userId,
        details,
      }),
    );

  describe('the archive', () => {
    it('hides the client with everything on it from everyone, an admin included', async () => {
      const { admin, anna, clientId, dealId, taskId, noteId } = work;
      await admin.delete(`/clients/${clientId}`).expect(204);

      for (const actor of [admin, anna]) {
        for (const path of [
          `/clients/${clientId}`,
          `/clients/${clientId}/managers`,
          `/deals/${dealId}`,
          `/deals/${dealId}/notes`,
          `/tasks/${taskId}`,
        ]) {
          await actor.get(path).expect(404);
        }
        await actor.patch(`/notes/${noteId}`, { content: 'Changed' }).expect(404);
        await actor.patch(`/deals/${dealId}`, { stage: 'WON' }).expect(404);
        await actor.post(`/clients/${clientId}/claim`).expect(404);
        for (const path of ['/deals', '/tasks']) await actor.get(path).expect(200, []);
        expect((await actor.get('/dashboard')).body).toMatchObject({ clients: 0, activeDeals: 0 });
      }
      expect((await admin.get('/clients/pool')).body).toMatchObject({ data: [] });
    });

    it('gives everything back on a restore, with the same managers', async () => {
      const { admin, anna, clientId, dealId, taskId, noteId } = work;
      const before = (await anna.get(`/clients/${clientId}/managers`).expect(200)).body as object;

      await admin.delete(`/clients/${clientId}`).expect(204);
      const archived = (await admin.get('/clients/archived').expect(200)).body as { data: unknown };
      expect(idsOf(archived.data)).toEqual([clientId]);
      await admin.post(`/clients/${clientId}/restore`).expect(201);

      await anna.get(`/clients/${clientId}/managers`).expect(200, before);
      await anna.get(`/tasks/${taskId}`).expect(200);
      const notes = await anna.get(`/deals/${dealId}/notes`).expect(200);
      expect(idsOf(notes.body)).toEqual([noteId]);
    });

    it('leaves tasks without a deal alone', async () => {
      const { admin, anna, clientId } = work;
      const id = idOf(
        await anna.post('/tasks', { title: 'Private', assigneeId: anna.id }).expect(201),
      );

      await admin.delete(`/clients/${clientId}`).expect(204);

      await anna.get(`/tasks/${id}`).expect(200);
    });

    it('is for admins; archiving or restoring twice changes nothing', async () => {
      const { admin, anna, clientId } = work;
      await anna.delete(`/clients/${clientId}`).expect(403);
      await anna.get('/clients/archived').expect(403);
      await admin.post(`/clients/${clientId}/restore`).expect(409);

      await admin.delete(`/clients/${clientId}`).expect(204);
      await admin.delete(`/clients/${clientId}`).expect(404);
    });
  });

  describe('leaving a client', () => {
    it('is refused while the manager has open tasks on it', async () => {
      const { anna, boris, clientId, taskId } = work;
      const leave = () => anna.delete(`/clients/${clientId}/managers/${anna.id}`);

      await leave().expect(409, /still has 1 open task/);

      await anna.post(`/clients/${clientId}/managers`, { userId: boris.id }).expect(201);
      await anna.patch(`/tasks/${taskId}`, { assigneeId: boris.id }).expect(200);
      await leave().expect(204);
      await anna.get(`/clients/${clientId}`).expect(404);
      await boris.get(`/tasks/${taskId}`).expect(200);
    });

    it('returns the client to the pool with the last manager', async () => {
      const { anna, boris, clientId, taskId } = work;
      await anna.patch(`/tasks/${taskId}/status`, { status: 'DONE' }).expect(200);
      await anna.delete(`/clients/${clientId}/managers/${anna.id}`).expect(204);

      const pool = (await boris.get('/clients/pool').expect(200)).body as { data: unknown };
      expect(idsOf(pool.data)).toEqual([clientId]);
    });

    it('a closed task of someone who left is reopened only together with a new assignee', async () => {
      const { anna, boris, clientId, taskId } = work;
      await anna.post(`/clients/${clientId}/managers`, { userId: boris.id }).expect(201);
      await anna.patch(`/tasks/${taskId}/status`, { status: 'DONE' }).expect(200);
      await anna.delete(`/clients/${clientId}/managers/${anna.id}`).expect(204);

      await boris.patch(`/tasks/${taskId}/status`, { status: 'TODO' }).expect(409);
      await boris.patch(`/tasks/${taskId}`, { status: 'TODO', assigneeId: anna.id }).expect(400);
      await boris.patch(`/tasks/${taskId}`, { status: 'TODO', assigneeId: boris.id }).expect(200);
    });
  });

  describe('the activity log', () => {
    it('has one record for each thing that was done, and no texts', async () => {
      const { admin, anna, clientId, dealId, taskId, noteId } = work;
      const by = (userId: number) => (action: string, entity: string, entityId: number) => ({
        action,
        entity,
        entityId,
        userId,
      });

      await expect(log()).resolves.toEqual([
        { ...by(admin.id)('CREATE', 'Client', clientId), details: null },
        { ...by(anna.id)('CLAIM', 'Client', clientId), details: null },
        { ...by(anna.id)('CREATE', 'Deal', dealId), details: { clientId } },
        { ...by(anna.id)('CREATE', 'Task', taskId), details: { assigneeId: anna.id, dealId } },
        { ...by(anna.id)('CREATE', 'Note', noteId), details: { dealId } },
      ]);
    });

    it('splits one request into the things it did', async () => {
      const { anna, dealId } = work;
      const before = (await log()).length;

      await anna.patch(`/deals/${dealId}`, { stage: 'WON', title: 'Secret', value: 5 }).expect(200);

      const entries = (await log()).slice(before);
      expect(entries).toEqual([
        expect.objectContaining({ action: 'CHANGE_STAGE', details: { stage: 'WON' } }),
        expect.objectContaining({ action: 'UPDATE', details: { fields: ['title', 'value'] } }),
      ]);
      expect(JSON.stringify(entries)).not.toContain('Secret');
    });

    it('gets nothing from a refused request', async () => {
      const { admin, anna, boris, clientId, dealId } = work;
      await anna.patch(`/deals/${dealId}`, { stage: 'WON' }).expect(200);
      const before = await log();

      await anna.patch(`/deals/${dealId}`, { title: 'x' }).expect(400);
      await anna.post('/clients', { name: 'Mine' }).expect(403);
      await boris.patch(`/deals/${dealId}`, { title: 'Mine' }).expect(404);
      await anna.patch(`/deals/${dealId}`, { stage: 'NEW' }).expect(409);
      await admin.post(`/clients/${clientId}/restore`).expect(409);

      await expect(log()).resolves.toEqual(before);
    });

    it('is read by admins only, newest first', async () => {
      const { admin, anna } = work;
      await anna.get('/activity').expect(403);

      const { data } = (await admin.get('/activity?limit=2').expect(200)).body as {
        data: object[];
      };
      expect(data).toMatchObject([{ entity: 'Note' }, { entity: 'Task' }]);
    });
  });
});
