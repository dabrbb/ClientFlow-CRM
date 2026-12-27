import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createTasksApi } from '@/lib/api/endpoints/tasks';
import { task } from '@/test/fixtures';
import { sendJson, startServer, type TestServer } from '@/test/http-server';

let server: TestServer;
beforeAll(async () => {
  server = await startServer((_, res) => sendJson(res, 200, [task()]));
});
afterAll(() => server.close());

it('asks for my tasks with mine=true and for all tasks with no query', async () => {
  const api = createTasksApi(createApiClient({ baseURL: server.url }));
  await expect(api.list({ mine: true })).resolves.toEqual([task()]);
  await api.list({ mine: false });
  expect(server.requests.map((r) => `${r.method} ${r.url}`)).toEqual([
    'GET /tasks?mine=true',
    'GET /tasks',
  ]);
});
