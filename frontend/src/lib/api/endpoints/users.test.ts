import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createActivityApi } from '@/lib/api/endpoints/activity';
import { createUsersApi } from '@/lib/api/endpoints/users';
import { isApiError } from '@/lib/api/errors';
import { createHarness } from '@/test/auth-harness';
import { startFakeAuthApi, TEST_EMAIL, TEST_PASSWORD, type FakeAuthApi } from '@/test/auth-server';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => undefined,
    (e: unknown) => e,
  );
const PEOPLE = [{ id: 3, name: 'Anna Petrova', role: 'MANAGER' }];

it('users and the activity log are read with the filters as query parameters', async () => {
  const server = await startServer((_req, res) => sendJson(res, 200, []));
  const client = createApiClient({ baseURL: server.url });
  await createUsersApi(client).list();
  await createActivityApi(client).list({
    page: 1,
    limit: 20,
    userId: 3,
    createdBefore: '2027-01-01',
  });
  expect(server.requests.map((r) => r.url)).toEqual([
    '/users',
    '/activity?page=1&limit=20&userId=3&createdBefore=2027-01-01',
  ]);
  await server.close();
});

describe('createUsersApi.colleagues over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createUsersApi>;
  let mode: 'ok' | 'hang' | 'broken' = 'ok';

  beforeAll(async () => {
    server = await startServer((_req, res) => {
      if (mode === 'hang') return;
      if (mode === 'broken')
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
      return sendJson(res, 200, PEOPLE);
    });
    api = createUsersApi(createApiClient({ baseURL: server.url, timeoutMs: 2000 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
    mode = 'ok';
  });

  it('asks GET /users/colleagues (never /users, which is for admins and carries emails)', async () => {
    const result = await api.colleagues();
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]?.method).toBe('GET');
    expect(server.requests[0]?.url).toBe('/users/colleagues');
    expect(result).toEqual(PEOPLE);
  });

  it('surfaces a 500 as server', async () => {
    mode = 'broken';
    const error = await failure(api.colleagues());
    expect(isApiError(error) && error.kind).toBe('server');
  });

  it('can be canceled, and an already aborted signal sends nothing', async () => {
    mode = 'hang';
    const controller = new AbortController();
    const pending = failure(api.colleagues(controller.signal));
    setTimeout(() => controller.abort(), 30);
    const error = await pending;
    expect(isApiError(error) && error.kind).toBe('canceled');

    server.requests.length = 0;
    const aborted = new AbortController();
    aborted.abort();
    const again = await failure(api.colleagues(aborted.signal));
    expect(isApiError(again) && again.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createUsersApi.colleagues with the signed-in client', () => {
  let fake: FakeAuthApi;
  beforeAll(async () => {
    fake = await startFakeAuthApi();
  });
  afterAll(() => fake.close());

  async function signedIn() {
    const h = createHarness(fake.server.url);
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    fake.server.requests.length = 0;
    return { h, api: createUsersApi(h.client) };
  }

  it('sends the Bearer token and returns only id, name and role', async () => {
    const { h, api } = await signedIn();
    const result = await api.colleagues();
    const request = fake.server.requests.at(-1);
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/users/colleagues');
    expect(result.map((u) => u.name)).toEqual(['Anna Petrova', 'Boris Ivanov', 'Root Admin']);
    for (const user of result) expect(Object.keys(user).sort()).toEqual(['id', 'name', 'role']);
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createUsersApi(createHarness(fake.server.url).client);
    const error = await failure(api.colleagues());
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('refreshes once and repeats the request when the access token has expired', async () => {
    const { api } = await signedIn();
    fake.expireAccessTokens();
    const before = fake.refreshCalls();
    expect(await api.colleagues()).toHaveLength(3);
    expect(fake.refreshCalls()).toBe(before + 1);
  });
});
