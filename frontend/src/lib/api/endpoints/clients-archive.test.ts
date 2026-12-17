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

describe('createClientsApi.archive over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;

  beforeAll(async () => {
    server = await startServer((req, res) => {
      const url = req.url ?? '';
      if (url === '/clients/9') return; // never answers
      if (url === '/clients/404')
        return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
      if (url === '/clients/403')
        return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden resource'));
      if (url === '/clients/500')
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

  it('sends DELETE /clients/:id with no body and resolves on 204', async () => {
    await expect(api.archive(5)).resolves.toBeUndefined();
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]?.method).toBe('DELETE');
    expect(server.requests[0]?.url).toBe('/clients/5');
  });

  it.each([0, -1, 1.5, NaN, Infinity, 2 ** 53])('sends nothing for the id %s', async (id) => {
    const error = await failure(api.archive(id));
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(server.requests).toHaveLength(0);
  });

  it('surfaces 404, 403, 500 and a timeout as the right kinds', async () => {
    const kinds = async (id: number) => {
      const error = await failure(api.archive(id));
      return isApiError(error) ? error.kind : 'none';
    };
    expect(await kinds(404)).toBe('not_found');
    expect(await kinds(403)).toBe('forbidden');
    expect(await kinds(500)).toBe('server');
    expect(await kinds(9)).toBe('timeout');
  });

  it('never repeats a DELETE by itself, even after a 5xx or a timeout', async () => {
    await failure(api.archive(500));
    expect(server.requests).toHaveLength(1);
    server.requests.length = 0;
    await failure(api.archive(9));
    expect(server.requests).toHaveLength(1);
  });

  it('an already aborted signal sends nothing', async () => {
    const aborted = new AbortController();
    aborted.abort();
    const error = await failure(api.archive(5, aborted.signal));
    expect(isApiError(error) && error.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createClientsApi.archive with the signed-in client', () => {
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
    await api.archive(12);
    const request = fake.server.requests.at(-1);
    expect(request?.method).toBe('DELETE');
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients/12');
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await failure(api.archive(1));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('refreshes once and repeats the DELETE when the access token has expired', async () => {
    const { api } = await signedIn();
    fake.expireAccessTokens();
    const before = fake.refreshCalls();
    await api.archive(3);
    expect(fake.refreshCalls()).toBe(before + 1);
  });

  it('maps the API refusals: 404, 403 and 5xx', async () => {
    const { api } = await signedIn();
    const kind = async (id: number) => {
      const error = await failure(api.archive(id));
      return isApiError(error) ? error.kind : 'none';
    };
    expect(await kind(404)).toBe('not_found');
    expect(await kind(403)).toBe('forbidden');
    expect(await kind(500)).toBe('server');
  });
});
