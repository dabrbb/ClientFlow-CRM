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

describe('createClientsApi.removeManager over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;

  beforeAll(async () => {
    server = await startServer((req, res) => {
      const url = req.url ?? '';
      if (url.endsWith('/managers/9')) return; // never answers
      if (url.endsWith('/managers/404'))
        return sendJson(res, 404, errorBody(404, 'Not Found', 'This user is not assigned'));
      if (url.endsWith('/managers/409'))
        return sendJson(
          res,
          409,
          errorBody(409, 'Conflict', 'This manager still has 3 open tasks'),
        );
      if (url.endsWith('/managers/500'))
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
      res.statusCode = 204;
      res.end();
    });
    api = createClientsApi(createApiClient({ baseURL: server.url, timeoutMs: 400 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
  });

  it('sends DELETE /clients/:id/managers/:userId with no body and resolves on 204', async () => {
    await expect(api.removeManager(5, 3)).resolves.toBeUndefined();
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]?.method).toBe('DELETE');
    expect(server.requests[0]?.url).toBe('/clients/5/managers/3');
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
  ])('sends nothing for client %s and user %s', async (clientId, userId) => {
    const error = await failure(api.removeManager(clientId, userId));
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(server.requests).toHaveLength(0);
  });

  it('surfaces 404, 409 (with the API text), 500 and a timeout as the right kinds', async () => {
    const missing = await failure(api.removeManager(5, 404));
    expect(isApiError(missing) && missing.kind).toBe('not_found');
    const busy = await failure(api.removeManager(5, 409));
    expect(isApiError(busy) && busy.kind).toBe('conflict');
    expect(isApiError(busy) && busy.message).toBe('This manager still has 3 open tasks');
    const broken = await failure(api.removeManager(5, 500));
    expect(isApiError(broken) && broken.kind).toBe('server');
    const slow = await failure(api.removeManager(5, 9));
    expect(isApiError(slow) && slow.kind).toBe('timeout');
  });

  it('never repeats a DELETE by itself, even after a 5xx or a timeout', async () => {
    await failure(api.removeManager(5, 500));
    expect(server.requests).toHaveLength(1);
    server.requests.length = 0;
    await failure(api.removeManager(5, 9));
    expect(server.requests).toHaveLength(1);
  });

  it('can be canceled, and an already aborted signal sends nothing', async () => {
    const aborted = new AbortController();
    aborted.abort();
    const error = await failure(api.removeManager(5, 3, aborted.signal));
    expect(isApiError(error) && error.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createClientsApi.removeManager with the signed-in client', () => {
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

  it('sends the Bearer token', async () => {
    const { h, api } = await signedIn();
    await api.removeManager(12, 4);
    const request = fake.server.requests.at(-1);
    expect(request?.method).toBe('DELETE');
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients/12/managers/4');
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await failure(api.removeManager(1, 3));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('refreshes once and repeats the DELETE when the access token has expired', async () => {
    const { api } = await signedIn();
    fake.expireAccessTokens();
    const before = fake.refreshCalls();
    await api.removeManager(3, 4);
    expect(fake.refreshCalls()).toBe(before + 1);
  });

  it('maps the API refusals: 404 (client or user), 409 and 5xx', async () => {
    const { api } = await signedIn();
    const noClient = await failure(api.removeManager(404, 3));
    expect(isApiError(noClient) && noClient.status).toBe(404);
    const noUser = await failure(api.removeManager(5, 404));
    expect(isApiError(noUser) && noUser.status).toBe(404);
    const busy = await failure(api.removeManager(5, 409));
    expect(isApiError(busy) && busy.kind).toBe('conflict');
    const broken = await failure(api.removeManager(5, 500));
    expect(isApiError(broken) && broken.kind).toBe('server');
  });
});
