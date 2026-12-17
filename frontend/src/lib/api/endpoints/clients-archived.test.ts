import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createClientsApi } from '@/lib/api/endpoints/clients';
import { isApiError } from '@/lib/api/errors';
import { createHarness } from '@/test/auth-harness';
import { startFakeAuthApi, TEST_EMAIL, TEST_PASSWORD, type FakeAuthApi } from '@/test/auth-server';
import { client, clientsPage } from '@/test/fixtures';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => undefined,
    (e: unknown) => e,
  );

describe('createClientsApi.listArchived over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;
  const lastUrl = () => new URL(server.requests.at(-1)?.url ?? '', 'http://x');

  beforeAll(async () => {
    server = await startServer((req, res) => {
      const url = new URL(req.url ?? '', 'http://x');
      if (url.pathname !== '/clients/archived')
        return sendJson(res, 404, errorBody(404, 'Not Found', 'no'));
      const page = url.searchParams.get('page');
      if (page === '0')
        return sendJson(res, 400, errorBody(400, 'Bad Request', ['page must not be less than 1']));
      if (page === '403')
        return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden resource'));
      if (page === '500')
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
      if (page === '7') return; // never answers
      return sendJson(
        res,
        200,
        clientsPage([client({ id: 9, deletedAt: '2026-12-10T12:00:00.000Z' })], {
          page: 2,
          limit: 10,
          total: 11,
        }),
      );
    });
    api = createClientsApi(createApiClient({ baseURL: server.url, timeoutMs: 2000 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
  });

  it('asks GET /clients/archived with no query for the defaults and returns the page', async () => {
    const page = await api.listArchived();
    expect(server.requests[0]?.method).toBe('GET');
    expect(lastUrl().pathname).toBe('/clients/archived');
    expect(lastUrl().search).toBe('');
    expect(page.meta.total).toBe(11);
    expect(page.data[0]?.deletedAt).toBe('2026-12-10T12:00:00.000Z');
  });

  it('sends explicit defaults as nothing, and other values as they are', async () => {
    await api.listArchived({ page: 1, limit: 10 });
    expect(lastUrl().search).toBe('');
    await api.listArchived({ page: 3, limit: 25 });
    expect(Object.fromEntries(lastUrl().searchParams)).toEqual({ page: '3', limit: '25' });
  });

  it('never sends a parameter the archive does not have (search, status, sort)', async () => {
    await api.listArchived({ page: 2, search: 'x', status: 'LEAD', sort: 'name' } as never);
    expect([...lastUrl().searchParams.keys()]).toEqual(['page']);
  });

  it('surfaces 400, 403 and 500 as the right kinds', async () => {
    const bad = await failure(api.listArchived({ page: 0 }));
    expect(isApiError(bad) && bad.kind).toBe('validation');
    expect(isApiError(bad) && bad.messages).toEqual(['page must not be less than 1']);
    const denied = await failure(api.listArchived({ page: 403 }));
    expect(isApiError(denied) && denied.kind).toBe('forbidden');
    const broken = await failure(api.listArchived({ page: 500 }));
    expect(isApiError(broken) && broken.kind).toBe('server');
  });

  it('can be canceled, and an already aborted signal sends nothing', async () => {
    const controller = new AbortController();
    const pending = failure(api.listArchived({ page: 7 }, controller.signal));
    setTimeout(() => controller.abort(), 30);
    const error = await pending;
    expect(isApiError(error) && error.kind).toBe('canceled');

    server.requests.length = 0;
    const aborted = new AbortController();
    aborted.abort();
    const again = await failure(api.listArchived({}, aborted.signal));
    expect(isApiError(again) && again.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createClientsApi.listArchived with the signed-in client', () => {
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
    const page = await api.listArchived({ page: 2 });
    const request = fake.server.requests.at(-1);
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients/archived?page=2');
    expect(page.meta.page).toBe(2);
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await failure(api.listArchived());
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('refreshes once and repeats the request when the access token has expired', async () => {
    const { api } = await signedIn();
    fake.expireAccessTokens();
    const before = fake.refreshCalls();
    await api.listArchived();
    expect(fake.refreshCalls()).toBe(before + 1);
  });

  it('a hand-added unknown parameter would be a 400 on the real API (what the wrapper prevents)', async () => {
    const { api } = await signedIn();
    await api.listArchived({ search: 'x' } as never);
    expect(fake.server.requests.at(-1)?.url).toBe('/clients/archived');
  });
});
