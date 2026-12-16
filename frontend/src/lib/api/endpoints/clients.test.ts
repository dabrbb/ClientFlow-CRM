import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import {
  CLIENTS_DEFAULTS,
  compactClientsQuery,
  createClientsApi,
} from '@/lib/api/endpoints/clients';
import { isApiError } from '@/lib/api/errors';
import { clientsPage, client } from '@/test/fixtures';
import { createHarness } from '@/test/auth-harness';
import { startFakeAuthApi, TEST_EMAIL, TEST_PASSWORD, type FakeAuthApi } from '@/test/auth-server';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

describe('compactClientsQuery', () => {
  it('keeps the API defaults in sync with the documented ones', () => {
    expect(CLIENTS_DEFAULTS).toEqual({ page: 1, limit: 10, sort: 'createdAt', order: 'desc' });
  });

  it('drops defaults, blank search and undefined values', () => {
    expect(
      compactClientsQuery({
        page: 1,
        limit: 10,
        sort: 'createdAt',
        order: 'desc',
        search: '   ',
        status: undefined,
      }),
    ).toEqual({});
  });

  it('keeps everything that differs and trims the search', () => {
    expect(
      compactClientsQuery({
        page: 2,
        limit: 50,
        search: ' x ',
        status: 'LOST',
        sort: 'name',
        order: 'asc',
      }),
    ).toEqual({ page: 2, limit: 50, search: 'x', status: 'LOST', sort: 'name', order: 'asc' });
  });

  it('is idempotent and does not change its input', () => {
    const input = { page: 3, search: ' q ' };
    const once = compactClientsQuery(input);
    expect(compactClientsQuery(once)).toEqual(once);
    expect(input).toEqual({ page: 3, search: ' q ' });
  });
});

describe('createClientsApi.list over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;
  const lastUrl = () => new URL(server.requests.at(-1)?.url ?? '', 'http://x');

  beforeAll(async () => {
    server = await startServer((req, res) => {
      const url = new URL(req.url ?? '', 'http://x');
      if (url.pathname === '/clients') {
        if (url.searchParams.get('search') === 'hang') return; // never answers
        return url.searchParams.get('search') === 'boom'
          ? sendJson(
              res,
              400,
              errorBody(400, 'Bad Request', ['limit must not be greater than 100']),
            )
          : sendJson(res, 200, clientsPage([client({ id: 7 })], { page: 2, limit: 10, total: 11 }));
      }
      return sendJson(res, 404, errorBody(404, 'Not Found', 'no'));
    });
    api = createClientsApi(createApiClient({ baseURL: server.url, timeoutMs: 2000 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
  });

  it('sends no query at all for the defaults', async () => {
    const page = await api.list();
    expect(lastUrl().pathname).toBe('/clients');
    expect(lastUrl().search).toBe('');
    expect(page.meta.total).toBe(11);
    expect(page.data[0]?.id).toBe(7);
  });

  it('sends no query for explicit defaults and a blank search', async () => {
    await api.list({ page: 1, limit: 10, sort: 'createdAt', order: 'desc', search: '  ' });
    expect(lastUrl().search).toBe('');
  });

  it('sends exactly the parameters that differ', async () => {
    await api.list({
      page: 3,
      limit: 25,
      search: ' acme ',
      status: 'ACTIVE',
      sort: 'name',
      order: 'asc',
    });
    expect(Object.fromEntries(lastUrl().searchParams)).toEqual({
      page: '3',
      limit: '25',
      search: 'acme',
      status: 'ACTIVE',
      sort: 'name',
      order: 'asc',
    });
  });

  it.each([
    'a&b=c',
    '100%',
    '50% off & more',
    '+34 600 000 000',
    'x+y',
    'Zoë Müller',
    '日本語の会社',
    'Ünïcödé 🚀',
    'a#b?c=d',
    'semi;colon,comma',
    '"quoted" \'single\' \\back',
    'path/with/slashes',
    'tab\tinside',
    'x[y]=z',
    '<script>alert(1)</script>',
    '%00 %zz %',
  ])('delivers the search %j unchanged', async (text) => {
    await api.list({ search: text });
    expect(lastUrl().searchParams.getAll('search')).toEqual([text.trim()]);
    expect([...lastUrl().searchParams.keys()]).toEqual(['search']);
  });

  it('a search that tries to smuggle another parameter stays one value', async () => {
    await api.list({ search: 'x&limit=100&managerId=1' });
    expect([...lastUrl().searchParams.keys()]).toEqual(['search']);
  });

  it('surfaces a 400 as a validation ApiError with the messages', async () => {
    const error = await api.list({ search: 'boom' }).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(isApiError(error) && error.messages).toEqual(['limit must not be greater than 100']);
  });

  it('can be canceled with an AbortSignal', async () => {
    const controller = new AbortController();
    const pending = api.list({ search: 'hang' }, controller.signal);
    setTimeout(() => controller.abort(), 30);
    const error = await pending.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.kind).toBe('canceled');
  });

  it('an already aborted signal rejects before anything is sent', async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await api.list({}, controller.signal).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createClientsApi.list with the signed-in client', () => {
  let fake: FakeAuthApi;
  beforeAll(async () => {
    fake = await startFakeAuthApi();
  });
  afterAll(() => fake.close());
  beforeEach(() => {
    fake.server.requests.length = 0;
  });

  async function signedIn() {
    const h = createHarness(fake.server.url);
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    fake.server.requests.length = 0;
    return { h, api: createClientsApi(h.client) };
  }

  it('sends the Bearer token', async () => {
    const { h, api } = await signedIn();
    await api.list({ page: 2 });
    const request = fake.server.requests.at(-1);
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients?page=2');
  });

  it('answers 401 as unauthorized when there is no session', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await api.list().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.kind).toBe('unauthorized');
    expect(isApiError(error) && error.status).toBe(401);
  });

  it('refreshes once and repeats the request when the access token has expired', async () => {
    const { api } = await signedIn();
    const before = fake.refreshCalls();
    fake.expireAccessTokens();
    const page = await api.list({ search: 'x' });
    expect(page.meta.total).toBe(0);
    expect(fake.refreshCalls() - before).toBe(1);
  });

  it('surfaces the API 400 for a limit it would refuse', async () => {
    const { api } = await signedIn();
    const error = await api.list({ limit: 1000 }).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(isApiError(error) && error.status).toBe(400);
  });
});
