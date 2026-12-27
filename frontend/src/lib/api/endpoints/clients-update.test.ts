import type { IncomingMessage } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { compactUpdateClientBody, createClientsApi } from '@/lib/api/endpoints/clients';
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
const readBody = async (req: IncomingMessage) => {
  let raw = '';
  for await (const chunk of req) raw += String(chunk);
  return raw;
};

describe('compactUpdateClientBody', () => {
  it('keeps only the keys given: a missing key stays missing, null stays null', () => {
    expect(compactUpdateClientBody({ name: 'A B' })).toEqual({ name: 'A B' });
    expect(Object.keys(compactUpdateClientBody({ email: null }))).toEqual(['email']);
    expect(JSON.stringify(compactUpdateClientBody({ phone: null }))).toBe('{"phone":null}');
    expect(compactUpdateClientBody({})).toEqual({});
    expect(compactUpdateClientBody({ name: undefined, email: undefined })).toEqual({});
  });

  it('trims strings and turns a blank email or phone into null', () => {
    expect(compactUpdateClientBody({ name: ' Bob ', email: ' a@b.co ', phone: ' 12345 ' })).toEqual(
      {
        name: 'Bob',
        email: 'a@b.co',
        phone: '12345',
      },
    );
    expect(compactUpdateClientBody({ email: '  ', phone: '' })).toEqual({
      email: null,
      phone: null,
    });
  });

  it('keeps the status as it is', () => {
    expect(compactUpdateClientBody({ status: 'LOST' })).toEqual({ status: 'LOST' });
  });

  it('drops any key the API does not take', () => {
    const dirty = { name: 'Bob', userId: 9, deletedAt: null } as never;
    expect(Object.keys(compactUpdateClientBody(dirty))).toEqual(['name']);
  });

  it('is idempotent and does not change its input', () => {
    const input = { name: ' Bob ', email: ' ' };
    const once = compactUpdateClientBody(input);
    expect(compactUpdateClientBody(once)).toEqual(once);
    expect(input).toEqual({ name: ' Bob ', email: ' ' });
  });
});

describe('createClientsApi.update over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;
  const bodies: string[] = [];

  beforeAll(async () => {
    server = await startServer(async (req, res) => {
      bodies.push(await readBody(req));
      const url = req.url ?? '';
      if (url === '/clients/404')
        return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
      if (url === '/clients/403')
        return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden'));
      if (url === '/clients/500')
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
      if (url === '/clients/400')
        return sendJson(res, 400, errorBody(400, 'Bad Request', ['email must be an email']));
      if (url === '/clients/9') return; // never answers
      return sendJson(res, 200, client({ id: 5, name: 'Updated' }));
    });
    api = createClientsApi(createApiClient({ baseURL: server.url, timeoutMs: 400 }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    server.requests.length = 0;
    bodies.length = 0;
  });

  it('sends PATCH /clients/:id with exactly the given fields and returns the whole client', async () => {
    const result = await api.update(5, { name: 'Updated' });
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]?.method).toBe('PATCH');
    expect(server.requests[0]?.url).toBe('/clients/5');
    expect(bodies[0]).toBe('{"name":"Updated"}');
    expect(result).toEqual(client({ id: 5, name: 'Updated' }));
  });

  it('sends a cleared field as null and a field left out as nothing', async () => {
    await api.update(5, { email: null });
    expect(bodies[0]).toBe('{"email":null}');
    await api.update(5, { phone: null, name: 'Z Z' });
    expect(JSON.parse(bodies[1] ?? '{}')).toEqual({ phone: null, name: 'Z Z' });
  });

  it('sends the normalized body: trimmed strings, a blank email or phone as null', async () => {
    await api.update(5, { name: '  Spaced  ', email: '   ', phone: ' 12345 ' });
    expect(JSON.parse(bodies[0] ?? '{}')).toEqual({ name: 'Spaced', email: null, phone: '12345' });
    await api.update(5, { userId: 9, name: 'Ok Name', status: 'LOST' } as never);
    expect(bodies[1]).toBe('{"name":"Ok Name","status":"LOST"}');
  });

  it('sends nothing for an empty body (the API would answer 400)', async () => {
    const error = await failure(api.update(5, {}));
    expect(isApiError(error) && error.kind).toBe('validation');
    const blank = await failure(api.update(5, { name: undefined }));
    expect(isApiError(blank) && blank.kind).toBe('validation');
    expect(server.requests).toHaveLength(0);
  });

  it.each([0, -1, 1.5, NaN, Infinity, 2 ** 53])('sends nothing for the id %s', async (id) => {
    const error = await failure(api.update(id, { name: 'Ok Name' }));
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(server.requests).toHaveLength(0);
  });

  it('surfaces 400 with its messages, 403, 404, 500 and a timeout as the right kinds', async () => {
    const bad = await failure(api.update(400, { email: 'x' }));
    expect(isApiError(bad) && bad.kind).toBe('validation');
    expect(isApiError(bad) && bad.messages).toEqual(['email must be an email']);
    const forbidden = await failure(api.update(403, { name: 'Ok Name' }));
    expect(isApiError(forbidden) && forbidden.kind).toBe('forbidden');
    const missing = await failure(api.update(404, { name: 'Ok Name' }));
    expect(isApiError(missing) && missing.kind).toBe('not_found');
    const broken = await failure(api.update(500, { name: 'Ok Name' }));
    expect(isApiError(broken) && broken.kind).toBe('server');
    const slow = await failure(api.update(9, { name: 'Ok Name' }));
    expect(isApiError(slow) && slow.kind).toBe('timeout');
  });

  it('can be canceled, and an already aborted signal sends nothing', async () => {
    const aborted = new AbortController();
    aborted.abort();
    const error = await failure(api.update(5, { name: 'Ok Name' }, aborted.signal));
    expect(isApiError(error) && error.kind).toBe('canceled');
    expect(server.requests).toHaveLength(0);
  });
});

describe('createClientsApi.update with the signed-in client', () => {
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

  it('sends the Bearer token and returns the merged client', async () => {
    const { h, api } = await signedIn();
    const result = await api.update(12, { name: 'Renamed', email: null });
    const request = fake.server.requests.at(-1);
    expect(request?.method).toBe('PATCH');
    expect(request?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
    expect(request?.url).toBe('/clients/12');
    expect(result).toMatchObject({
      id: 12,
      name: 'Renamed',
      email: null,
      phone: '+34 600 000 000',
    });
  });

  it('answers 401 as unauthorized without a session', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await failure(api.update(1, { name: 'Ok Name' }));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('refreshes once and repeats the PATCH when the access token has expired', async () => {
    const { api } = await signedIn();
    fake.expireAccessTokens();
    const before = fake.refreshCalls();
    const result = await api.update(3, { name: 'After Refresh' });
    expect(result.name).toBe('After Refresh');
    expect(fake.refreshCalls()).toBe(before + 1);
  });

  it('maps the API refusals: 400 for a short name, 403, 404 and 5xx', async () => {
    const { api } = await signedIn();
    const bad = await failure(api.update(5, { name: 'A' }));
    expect(isApiError(bad) && bad.kind).toBe('validation');
    expect(isApiError(bad) && bad.messages).toEqual([
      'name must be longer than or equal to 2 characters',
    ]);
    const f = await failure(api.update(403, { name: 'Ok Name' }));
    expect(isApiError(f) && f.status).toBe(403);
    const m = await failure(api.update(404, { name: 'Ok Name' }));
    expect(isApiError(m) && m.status).toBe(404);
    const s = await failure(api.update(500, { name: 'Ok Name' }));
    expect(isApiError(s) && s.kind).toBe('server');
  });
});
