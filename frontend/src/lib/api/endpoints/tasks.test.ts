import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createTasksApi } from '@/lib/api/endpoints/tasks';
import { isApiError } from '@/lib/api/errors';
import { task } from '@/test/fixtures';
import { sendJson, startServer, type TestServer } from '@/test/http-server';

let server: TestServer;
beforeAll(async () => {
  server = await startServer((_, res) => sendJson(res, 200, [task()]));
});
afterAll(() => server.close());
beforeEach(() => {
  server.requests.length = 0;
});

it('asks for my tasks with mine=true and for all tasks with no query', async () => {
  const api = createTasksApi(createApiClient({ baseURL: server.url }));
  await expect(api.list({ mine: true })).resolves.toEqual([task()]);
  await api.list({ mine: false });
  expect(server.requests.map((r) => `${r.method} ${r.url}`)).toEqual([
    'GET /tasks?mine=true',
    'GET /tasks',
  ]);
});

it('creates, reads and changes a task; a bad id sends nothing', async () => {
  const api = createTasksApi(createApiClient({ baseURL: server.url }));
  await api.create({ title: 'Call', status: 'TODO', assigneeId: 1 });
  await api.get(4);
  await api.update(4, { status: 'DONE' });
  const bad = await api.update(0, { status: 'DONE' }).catch((e: unknown) => e);
  expect(isApiError(bad) && bad.kind).toBe('validation');
  expect(server.requests.map((r) => `${r.method} ${r.url}`)).toEqual([
    'POST /tasks',
    'GET /tasks/4',
    'PATCH /tasks/4',
  ]);
});
