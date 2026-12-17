import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createClientsApi } from '@/lib/api/endpoints/clients';
import { isApiError } from '@/lib/api/errors';
import { client } from '@/test/fixtures';
import { createHarness } from '@/test/auth-harness';
import { startFakeAuthApi, TEST_EMAIL, TEST_PASSWORD, type FakeAuthApi } from '@/test/auth-server';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => undefined,
    (e: unknown) => e,
  );

describe('createClientsApi.get over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;

  beforeAll(async () => {
    server = await startServer((req, res) => {
      const url = req.url ?? '';
      if (url === '/clients/404')
        return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
      if (url === '/clients/500')
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
      if (url === '/clients/9') return; // never answers
      return sendJson(res, 200, client({ id: 5, name: 'Acme Ltd', email: 'a@acme.com' }));
    });
    api = createClientsApi(createApiClient({ baseURL: server.url, timeoutMs: 2000 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
  });

  it('asks GET /clients/:id and returns the client as it came', async () => {
    const result = await api.get(5);
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]?.method).toBe('GET');
    expect(server.requests[0]?.url).toBe('/clients/5');
    expect(result).toEqual(client({ id: 5, name: 'Acme Ltd', email: 'a@acme.com' }));
  });

  it.each([0, -1, 1.5, NaN, Infinity, 2 ** 53])('sends nothing for the id %s', async (id) => {
    const error = await failure(api.get(id));
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(server.requests).toHaveLength(0);
  });

  it('surfaces a 404 as not_found and a 500 as server', async () => {
    const missing = await failure(api.get(404));
    expect(isApiError(missing) && missing.kind).toBe('not_found');
    expect(isApiError(missing) && missing.status).toBe(404);
    const broken = await failure(api.get(500));
    expect(isApiError(broken) && broken.kind).toBe('server');
  });

  it('can be canceled, and an already aborted signal sends nothing', async () => {
    const controller = new AbortController();
    const pending = failure(api.get(9, controller.signal));
    setTimeout(() => controller.abort(), 30);
    const error = await pending;
    expect(isApiError(error) && error.kind).toBe('canceled');

    server.requests.length = 0;
    const aborted = new AbortController();
    aborted.abort();
    const again = await failure(api.get(5, aborted.signal));
    expect(isApiError(again) && again.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createClientsApi.get with the signed-in client', () => {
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
    const result = await api.get(12);
    const request = fake.server.requests.at(-1);
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients/12');
    expect(result.id).toBe(12);
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await failure(api.get(1));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('refreshes once and repeats the request when the access token has expired', async () => {
    const { api } = await signedIn();
    fake.expireAccessTokens();
    const before = fake.refreshCalls();
    const result = await api.get(3);
    expect(result.id).toBe(3);
    expect(fake.refreshCalls()).toBe(before + 1);
  });
});
