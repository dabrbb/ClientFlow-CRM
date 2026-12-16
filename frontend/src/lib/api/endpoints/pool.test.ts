import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import { POOL_API_DEFAULTS, compactPoolQuery, createPoolApi } from '@/lib/api/endpoints/pool';
import { createHarness } from '@/test/auth-harness';
import { startFakeAuthApi, TEST_EMAIL, TEST_PASSWORD, type FakeAuthApi } from '@/test/auth-server';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';
import { poolClient, poolPage } from '@/test/fixtures';

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => undefined,
    (e: unknown) => e,
  );

describe('compactPoolQuery', () => {
  it('matches the documented API defaults', () => {
    expect(POOL_API_DEFAULTS).toEqual({ page: 1, limit: 10 });
  });

  it('drops defaults and undefined, keeps the rest', () => {
    expect(compactPoolQuery({ page: 1, limit: 10 })).toEqual({});
    expect(compactPoolQuery({ page: undefined, limit: undefined })).toEqual({});
    expect(compactPoolQuery({ page: 3, limit: 50 })).toEqual({ page: 3, limit: 50 });
    expect(compactPoolQuery({ page: 1, limit: 25 })).toEqual({ limit: 25 });
  });

  it('is idempotent and does not change its input', () => {
    const input = { page: 2, limit: 10 };
    const once = compactPoolQuery(input);
    expect(compactPoolQuery(once)).toEqual(once);
    expect(input).toEqual({ page: 2, limit: 10 });
  });
});

describe('createPoolApi.list over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createPoolApi>;
  const lastUrl = () => new URL(server.requests.at(-1)?.url ?? '', 'http://x');

  beforeAll(async () => {
    server = await startServer((req, res) => {
      const url = new URL(req.url ?? '', 'http://x');
      if (url.pathname !== '/clients/pool')
        return sendJson(res, 404, errorBody(404, 'Not Found', 'no'));
      if (url.searchParams.get('page') === '0') {
        return sendJson(res, 400, errorBody(400, 'Bad Request', ['page must not be less than 1']));
      }
      if (url.searchParams.get('page') === '7') return; // never answers
      return sendJson(
        res,
        200,
        poolPage([poolClient({ id: 9 })], { page: 2, limit: 10, total: 11 }),
      );
    });
    api = createPoolApi(createApiClient({ baseURL: server.url, timeoutMs: 2000 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
  });

  it('asks /clients/pool with no query for the defaults and returns the page', async () => {
    const page = await api.list();
    expect(lastUrl().pathname).toBe('/clients/pool');
    expect(lastUrl().search).toBe('');
    expect(page.meta.total).toBe(11);
    expect(page.data[0]).toEqual({
      id: 9,
      name: 'Acme Ltd',
      status: 'LEAD',
      createdAt: '2026-12-01T00:00:00.000Z',
    });
  });

  it('sends explicit defaults as nothing, and other values as they are', async () => {
    await api.list({ page: 1, limit: 10 });
    expect(lastUrl().search).toBe('');
    await api.list({ page: 3, limit: 25 });
    expect(Object.fromEntries(lastUrl().searchParams)).toEqual({ page: '3', limit: '25' });
  });

  it('never sends a parameter the pool does not have (search, status, sort)', async () => {
    await api.list({ page: 2, search: 'x', status: 'LEAD', sort: 'name' } as never);
    expect([...lastUrl().searchParams.keys()]).toEqual(['page']);
  });

  it('surfaces a 400 as a validation ApiError with its messages', async () => {
    const error = await failure(api.list({ page: 0 }));
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(isApiError(error) && error.messages).toEqual(['page must not be less than 1']);
  });

  it('can be canceled, and an already aborted signal sends nothing', async () => {
    const controller = new AbortController();
    const pending = failure(api.list({ page: 7 }, controller.signal));
    setTimeout(() => controller.abort(), 30);
    const error = await pending;
    expect(isApiError(error) && error.kind).toBe('canceled');

    server.requests.length = 0;
    const aborted = new AbortController();
    aborted.abort();
    const again = await failure(api.list({}, aborted.signal));
    expect(isApiError(again) && again.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createPoolApi.list with the signed-in client', () => {
  let fake: FakeAuthApi;
  beforeAll(async () => {
    fake = await startFakeAuthApi();
  });
  afterAll(() => fake.close());

  async function signedIn() {
    const h = createHarness(fake.server.url);
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    fake.server.requests.length = 0;
    return { h, api: createPoolApi(h.client) };
  }

  it('sends the Bearer token', async () => {
    const { h, api } = await signedIn();
    await api.list({ page: 2 });
    const request = fake.server.requests.at(-1);
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients/pool?page=2');
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createPoolApi(createHarness(fake.server.url).client);
    const error = await failure(api.list());
    expect(isApiError(error) && error.kind).toBe('unauthorized');
    expect(isApiError(error) && error.status).toBe(401);
  });

  it('refreshes once and repeats the request when the access token has expired', async () => {
    const { api } = await signedIn();
    const before = fake.refreshCalls();
    fake.expireAccessTokens();
    const page = await api.list();
    expect(page.meta.total).toBe(0);
    expect(fake.refreshCalls() - before).toBe(1);
  });

  it('a hand-added unknown parameter would be a 400 on the real API (what the validator prevents)', async () => {
    const { h } = await signedIn();
    const error = await failure(h.client.get('/clients/pool', { params: { search: 'x' } }));
    expect(isApiError(error) && error.kind).toBe('validation');
  });
});

describe('createPoolApi.claim', () => {
  let fake: FakeAuthApi;
  beforeAll(async () => {
    fake = await startFakeAuthApi();
  });
  afterAll(() => fake.close());

  async function signedIn() {
    const h = createHarness(fake.server.url);
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    fake.server.requests.length = 0;
    return { h, api: createPoolApi(h.client) };
  }

  it('POSTs /clients/:id/claim with the Bearer token and no body, and returns the client', async () => {
    const { h, api } = await signedIn();
    const claimed = await api.claim(12);
    const request = fake.server.requests.at(-1);
    expect(request?.method).toBe('POST');
    expect(request?.url).toBe('/clients/12/claim');
    expect(request?.headers.authorization).toBe('Bearer ' + h.tokens.getAccess());
    expect([undefined, '0']).toContain(request?.headers['content-length']);
    expect(claimed.id).toBe(12);
  });

  it('409 is a conflict ApiError with the API text', async () => {
    const { api } = await signedIn();
    const error = await failure(api.claim(409));
    expect(isApiError(error) && error.kind).toBe('conflict');
    expect(isApiError(error) && error.status).toBe(409);
    expect(isApiError(error) && error.message).toBe('This client is already assigned to a manager');
  });

  it('404 is a not_found ApiError', async () => {
    const { api } = await signedIn();
    const error = await failure(api.claim(404));
    expect(isApiError(error) && error.kind).toBe('not_found');
  });

  it('5xx is a server ApiError', async () => {
    const { api } = await signedIn();
    const error = await failure(api.claim(500));
    expect(isApiError(error) && error.kind).toBe('server');
  });

  it.each([0, -1, 1.5, NaN, Infinity, 2 ** 60])(
    'id %s is refused before any request',
    async (id) => {
      const { api } = await signedIn();
      const error = await failure(api.claim(id));
      expect(isApiError(error) && error.kind).toBe('validation');
      expect(fake.server.requests).toHaveLength(0);
    },
  );

  it('an aborted signal sends nothing and reports canceled', async () => {
    const { api } = await signedIn();
    const controller = new AbortController();
    controller.abort();
    const error = await failure(api.claim(5, controller.signal));
    expect(isApiError(error) && error.kind).toBe('canceled');
    expect(fake.server.requests).toHaveLength(0);
  });

  it('401 without a session is unauthorized', async () => {
    const api = createPoolApi(createHarness(fake.server.url).client);
    const error = await failure(api.claim(5));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('an expired access token: one refresh, then the POST is repeated once and succeeds', async () => {
    const { api } = await signedIn();
    const before = fake.refreshCalls();
    fake.expireAccessTokens();
    const claimed = await api.claim(21);
    expect(claimed.id).toBe(21);
    expect(fake.refreshCalls() - before).toBe(1);
    const posts = fake.server.requests.filter(
      (r) => r.method === 'POST' && r.url === '/clients/21/claim',
    );
    expect(posts).toHaveLength(2);
  });
});
