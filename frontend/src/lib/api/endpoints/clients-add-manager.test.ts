import type { IncomingMessage } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createClientsApi } from '@/lib/api/endpoints/clients';
import { isApiError } from '@/lib/api/errors';
import { createHarness } from '@/test/auth-harness';
import { startFakeAuthApi, TEST_EMAIL, TEST_PASSWORD, type FakeAuthApi } from '@/test/auth-server';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => undefined,
    (e: unknown) => e,
  );
const readBody = async (req: IncomingMessage) => {
  let raw = '';
  for await (const chunk of req) raw += String(chunk);
  return raw;
};
const LINK = {
  id: 3,
  name: 'Anna Petrova',
  role: 'MANAGER',
  assignedAt: '2026-12-01T00:00:00.000Z',
};

describe('createClientsApi.addManager over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;
  const bodies: string[] = [];

  beforeAll(async () => {
    server = await startServer(async (req, res) => {
      bodies.push(await readBody(req));
      const url = req.url ?? '';
      const userId = (JSON.parse(bodies.at(-1) || '{}') as { userId?: number }).userId;
      if (url === '/clients/404/managers')
        return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
      if (userId === 409)
        return sendJson(res, 409, errorBody(409, 'Conflict', 'This user is already assigned'));
      if (userId === 500)
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
      if (userId === 400)
        return sendJson(
          res,
          400,
          errorBody(400, 'Bad Request', ['userId must be a positive number']),
        );
      if (userId === 9) return; // never answers
      return sendJson(res, 201, LINK);
    });
    api = createClientsApi(createApiClient({ baseURL: server.url, timeoutMs: 400 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
    bodies.length = 0;
  });

  it('sends POST /clients/:id/managers with only { userId } and returns the link', async () => {
    const result = await api.addManager(5, 3);
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]?.method).toBe('POST');
    expect(server.requests[0]?.url).toBe('/clients/5/managers');
    expect(bodies[0]).toBe('{"userId":3}');
    expect(result).toEqual(LINK);
  });

  it.each([
    [0, 3],
    [-1, 3],
    [1.5, 3],
    [NaN, 3],
    [2 ** 53, 3],
    [5, 0],
    [5, -2],
    [5, 2.5],
    [5, NaN],
    [5, Infinity],
    [5, 2 ** 53],
  ])('sends nothing for client %s and user %s', async (clientId, userId) => {
    const error = await failure(api.addManager(clientId, userId));
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(server.requests).toHaveLength(0);
  });

  it('surfaces 400, 404, 409, 500 and a timeout as the right kinds', async () => {
    const bad = await failure(api.addManager(5, 400));
    expect(isApiError(bad) && bad.kind).toBe('validation');
    const missing = await failure(api.addManager(404, 3));
    expect(isApiError(missing) && missing.kind).toBe('not_found');
    const taken = await failure(api.addManager(5, 409));
    expect(isApiError(taken) && taken.kind).toBe('conflict');
    const broken = await failure(api.addManager(5, 500));
    expect(isApiError(broken) && broken.kind).toBe('server');
    const slow = await failure(api.addManager(5, 9));
    expect(isApiError(slow) && slow.kind).toBe('timeout');
  });

  it('never repeats a POST by itself, even after a 5xx or a timeout', async () => {
    await failure(api.addManager(5, 500));
    expect(server.requests).toHaveLength(1);
    server.requests.length = 0;
    await failure(api.addManager(5, 9));
    expect(server.requests).toHaveLength(1);
  });

  it('can be canceled, and an already aborted signal sends nothing', async () => {
    const aborted = new AbortController();
    aborted.abort();
    const error = await failure(api.addManager(5, 3, aborted.signal));
    expect(isApiError(error) && error.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createClientsApi.addManager with the signed-in client', () => {
  let fake: FakeAuthApi;
  beforeAll(async () => {
    fake = await startFakeAuthApi();
  });
  afterAll(() => fake.close());

  async function signedIn() {
    const h = createHarness(fake.server.url);
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    fake.server.requests.length = 0;
    return { h, api: createClientsApi(h.client) };
  }

  it('sends the Bearer token and returns the new link', async () => {
    const { h, api } = await signedIn();
    const result = await api.addManager(12, 4);
    const request = fake.server.requests.at(-1);
    expect(request?.method).toBe('POST');
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients/12/managers');
    expect(result).toMatchObject({ id: 4, role: 'MANAGER' });
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await failure(api.addManager(1, 3));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('refreshes once and repeats the POST when the access token has expired', async () => {
    const { api } = await signedIn();
    fake.expireAccessTokens();
    const before = fake.refreshCalls();
    const result = await api.addManager(3, 4);
    expect(result.id).toBe(4);
    expect(fake.refreshCalls()).toBe(before + 1);
  });

  it('maps the API refusals: 404 (client or user), 409 and 5xx', async () => {
    const { api } = await signedIn();
    const noClient = await failure(api.addManager(404, 3));
    expect(isApiError(noClient) && noClient.status).toBe(404);
    const noUser = await failure(api.addManager(5, 404));
    expect(isApiError(noUser) && noUser.status).toBe(404);
    const taken = await failure(api.addManager(5, 409));
    expect(isApiError(taken) && taken.kind).toBe('conflict');
    const broken = await failure(api.addManager(5, 500));
    expect(isApiError(broken) && broken.kind).toBe('server');
  });
});
