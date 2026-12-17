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
const MANAGERS = [
  { id: 3, name: 'Anna Petrova', role: 'MANAGER', assignedAt: '2026-12-01T00:00:00.000Z' },
];

describe('createClientsApi.managers over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;

  beforeAll(async () => {
    server = await startServer((req, res) => {
      const url = req.url ?? '';
      if (url === '/clients/404/managers')
        return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
      if (url === '/clients/500/managers')
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
      if (url === '/clients/9/managers') return; // never answers
      if (url === '/clients/1/managers') return sendJson(res, 200, []);
      return sendJson(res, 200, MANAGERS);
    });
    api = createClientsApi(createApiClient({ baseURL: server.url, timeoutMs: 2000 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
  });

  it('asks GET /clients/:id/managers with no query and returns the list as it came', async () => {
    const result = await api.managers(5);
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]?.method).toBe('GET');
    expect(server.requests[0]?.url).toBe('/clients/5/managers');
    expect(result).toEqual(MANAGERS);
  });

  it('returns an empty list for a client in the pool', async () => {
    expect(await api.managers(1)).toEqual([]);
  });

  it.each([0, -1, 1.5, NaN, Infinity, 2 ** 53])('sends nothing for the id %s', async (id) => {
    const error = await failure(api.managers(id));
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(server.requests).toHaveLength(0);
  });

  it('surfaces a 404 as not_found and a 500 as server', async () => {
    const missing = await failure(api.managers(404));
    expect(isApiError(missing) && missing.kind).toBe('not_found');
    const broken = await failure(api.managers(500));
    expect(isApiError(broken) && broken.kind).toBe('server');
  });

  it('can be canceled, and an already aborted signal sends nothing', async () => {
    const controller = new AbortController();
    const pending = failure(api.managers(9, controller.signal));
    setTimeout(() => controller.abort(), 30);
    const error = await pending;
    expect(isApiError(error) && error.kind).toBe('canceled');

    server.requests.length = 0;
    const aborted = new AbortController();
    aborted.abort();
    const again = await failure(api.managers(5, aborted.signal));
    expect(isApiError(again) && again.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createClientsApi.managers with the signed-in client', () => {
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

  it('sends the Bearer token and reads the list', async () => {
    const { h, api } = await signedIn();
    const result = await api.managers(12);
    const request = fake.server.requests.at(-1);
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients/12/managers');
    expect(result.map((m) => m.name)).toEqual(['Anna Petrova', 'Root Admin']);
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await failure(api.managers(1));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('refreshes once and repeats the request when the access token has expired', async () => {
    const { api } = await signedIn();
    fake.expireAccessTokens();
    const before = fake.refreshCalls();
    const result = await api.managers(3);
    expect(result).toHaveLength(2);
    expect(fake.refreshCalls()).toBe(before + 1);
  });
});
