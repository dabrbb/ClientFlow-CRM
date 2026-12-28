import { createWorkspace, idOf, idsOf, Workspace } from './support/actors';
import { E2eApp, startE2eApp } from './support/e2e-app';

const MISSING = 999_999;

describe('Who sees what (e2e)', () => {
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

  const ids = async (request: PromiseLike<{ body: unknown }>) => {
    const { body } = await request;
    return idsOf(Array.isArray(body) ? body : (body as { data: unknown }).data);
  };

  describe('a manager who does not work with the client', () => {
    // The same answer as for a record that does not exist, so nothing tells that it does.
    it('gets the answer of a missing record everywhere', async () => {
      const { boris, clientId, dealId, taskId, noteId } = work;
      const routes: [string, () => PromiseLike<{ status: number; body: unknown }>][] = [
        ['client', () => boris.get(`/clients/${clientId}`)],
        ['client', () => boris.patch(`/clients/${clientId}`, { name: 'Mine' })],
        ['client', () => boris.get(`/clients/${clientId}/managers`)],
        ['client', () => boris.post(`/clients/${clientId}/managers`, { userId: boris.id })],
        ['client', () => boris.delete(`/clients/${clientId}/managers/${work.anna.id}`)],
        ['client', () => boris.post('/deals', { title: 'Mine', clientId })],
        ['deal', () => boris.get(`/deals/${dealId}`)],
        ['deal', () => boris.patch(`/deals/${dealId}`, { stage: 'LOST' })],
        ['deal', () => boris.get(`/deals/${dealId}/notes`)],
        ['deal', () => boris.post(`/deals/${dealId}/notes`, { content: 'Hi' })],
        ['deal', () => boris.post('/tasks', { title: 'Mine', assigneeId: boris.id, dealId })],
        ['task', () => boris.get(`/tasks/${taskId}`)],
        ['task', () => boris.patch(`/tasks/${taskId}`, { assigneeId: boris.id })],
        ['task', () => boris.patch(`/tasks/${taskId}/status`, { status: 'DONE' })],
        ['note', () => boris.patch(`/notes/${noteId}`, { content: 'Changed' })],
        ['note', () => boris.delete(`/notes/${noteId}`)],
      ];
      const missing: Record<string, { body: unknown }> = {
        client: await boris.get(`/clients/${MISSING}`).expect(404),
        deal: await boris.get(`/deals/${MISSING}`).expect(404),
        task: await boris.get(`/tasks/${MISSING}`).expect(404),
        note: await boris.delete(`/notes/${MISSING}`).expect(404),
      };

      for (const [index, [kind, send]] of routes.entries()) {
        const response = await send();
        const { message, error } = response.body as { message: string; error: string };
        expect({ index, status: response.status, message, error }).toEqual({
          index,
          status: 404,
          message: (missing[kind].body as { message: string }).message,
          error: 'Not Found',
        });
      }

      await work.anna.get(`/tasks/${taskId}`).expect(200, /"status":"TODO"/);
      await work.anna.get(`/deals/${dealId}`).expect(200, /"stage":"NEW"/);
    });

    it('finds nothing in the lists and on the dashboard', async () => {
      for (const path of ['/clients', '/deals', '/tasks']) {
        await expect(ids(work.boris.get(path))).resolves.toEqual([]);
      }
      const dashboard = await work.boris.get('/dashboard').expect(200);
      expect(dashboard.body).toMatchObject({ clients: 0, activeDeals: 0, tasksToday: 0 });
    });
  });

  it('an admin sees everything without being assigned', async () => {
    const { admin, clientId, dealId, taskId } = work;

    await expect(ids(admin.get('/clients'))).resolves.toEqual([clientId]);
    await expect(ids(admin.get('/deals'))).resolves.toEqual([dealId]);
    await expect(ids(admin.get('/tasks'))).resolves.toEqual([taskId]);
  });

  it('the pool shows no contacts, and its clients open only after a claim', async () => {
    const { admin, boris } = work;
    const id = idOf(
      await admin.post('/clients', { name: 'Free', email: 'free@example.com' }).expect(201),
    );

    const pool = (await boris.get('/clients/pool').expect(200)).body as { data: object[] };
    expect(pool.data).toHaveLength(1);
    expect(Object.keys(pool.data[0]).sort()).toEqual(['createdAt', 'id', 'name', 'status']);
    await boris.get(`/clients/${id}`).expect(404);

    await boris.post(`/clients/${id}/claim`).expect(201);
    await boris.get(`/clients/${id}`).expect(200, /free@example\.com/);
    await expect(ids(boris.get('/clients/pool'))).resolves.toEqual([]);
  });

  it('joining and leaving a client changes access at once, with the same token', async () => {
    const { anna, boris, clientId, dealId } = work;

    await anna.post(`/clients/${clientId}/managers`, { userId: boris.id }).expect(201);
    await boris.get(`/deals/${dealId}`).expect(200);

    await anna.delete(`/clients/${clientId}/managers/${boris.id}`).expect(204);
    await boris.get(`/deals/${dealId}`).expect(404);
  });

  it('a colleague on the client reads a note but does not change it, and sees no email', async () => {
    const { admin, anna, boris, clientId, dealId, taskId, noteId } = work;
    await anna.post(`/clients/${clientId}/managers`, { userId: boris.id }).expect(201);

    const notes = await boris.get(`/deals/${dealId}/notes`).expect(200);
    const task = await boris.get(`/tasks/${taskId}`).expect(200);
    expect(JSON.stringify([notes.body, task.body])).not.toContain('@staff.example.com');

    await boris.patch(`/notes/${noteId}`, { content: 'Changed' }).expect(403);
    await boris.delete(`/notes/${noteId}`).expect(403);
    await admin.patch(`/notes/${noteId}`, { content: 'Changed' }).expect(200);
  });

  it('a task without a deal belongs to its assignee and the admins', async () => {
    const { admin, anna, boris } = work;
    const id = idOf(
      await boris.post('/tasks', { title: 'Private', assigneeId: boris.id }).expect(201),
    );

    await boris.get(`/tasks/${id}`).expect(200);
    await admin.get(`/tasks/${id}`).expect(200);
    await anna.get(`/tasks/${id}`).expect(404);
    await anna.post('/tasks', { title: 'For Boris', assigneeId: boris.id }).expect(403);
  });
});
