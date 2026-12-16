import type { IncomingMessage } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { compactCreateClientBody, createClientsApi } from '@/lib/api/endpoints/clients';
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

describe('compactCreateClientBody', () => {
  it('trims and leaves out blank optional fields', () => {
    expect(compactCreateClientBody({ name: '  Acme  ', email: '   ', phone: '' })).toEqual({
      name: 'Acme',
    });
    expect(
      compactCreateClientBody({ name: 'Acme', email: ' a@b.co ', phone: ' +34 600 000 000 ' }),
    ).toEqual({ name: 'Acme', email: 'a@b.co', phone: '+34 600 000 000' });
  });

  it('never carries a key that is not name, email or phone', () => {
    const dirty = { name: 'Acme', status: 'ACTIVE', userId: 1 } as never;
    expect(Object.keys(compactCreateClientBody(dirty))).toEqual(['name']);
  });

  it('is idempotent and does not change its input', () => {
    const input = { name: ' Acme ', email: ' ', phone: '12345' };
    const once = compactCreateClientBody(input);
    expect(compactCreateClientBody(once)).toEqual(once);
    expect(input).toEqual({ name: ' Acme ', email: ' ', phone: '12345' });
  });
});

describe('createClientsApi.create over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createClientsApi>;
  const bodies: string[] = [];
  let hangs = false;

  beforeAll(async () => {
    server = await startServer(async (req, res) => {
      bodies.push(await readBody(req));
      if (hangs) return; // never answers
      const name = (JSON.parse(bodies.at(-1) ?? '{}') as { name?: string }).name;
      if (name === 'Bad') {
        return sendJson(
          res,
          400,
          errorBody(400, 'Bad Request', [
            'email must be an email',
            'phone must be shorter than or equal to 30 characters',
          ]),
        );
      }
      if (name === 'Forbidden')
        return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden resource'));
      if (name === 'Boom')
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
      if (name === 'Busy')
        return sendJson(res, 503, errorBody(503, 'Service Unavailable', 'Service unavailable'));
      return sendJson(res, 201, client({ id: 9, name: name ?? '', status: 'LEAD', userId: 1 }));
    });
    api = createClientsApi(createApiClient({ baseURL: server.url, timeoutMs: 400 }));
  });
  afterAll(() => server.close());

  const last = () => server.requests.at(-1);

  it('POSTs /clients with a JSON body and returns the created client', async () => {
    const created = await api.create({
      name: 'Acme Ltd',
      email: 'a@b.co',
      phone: '+34 600 000 000',
    });
    expect(last()?.method).toBe('POST');
    expect(last()?.url).toBe('/clients');
    expect(last()?.headers['content-type']).toContain('application/json');
    expect(JSON.parse(bodies.at(-1) ?? '')).toEqual({
      name: 'Acme Ltd',
      email: 'a@b.co',
      phone: '+34 600 000 000',
    });
    expect(created).toMatchObject({ id: 9, name: 'Acme Ltd', status: 'LEAD' });
  });

  it('sends only the name when the optional fields are blank (never "")', async () => {
    await api.create({ name: ' Acme ', email: '', phone: '  ' });
    expect(JSON.parse(bodies.at(-1) ?? '')).toEqual({ name: 'Acme' });
    expect(bodies.at(-1)).not.toContain('email');
    expect(bodies.at(-1)).not.toContain('phone');
  });

  it('400 is a validation ApiError that keeps every message', async () => {
    const error = await failure(api.create({ name: 'Bad' }));
    expect(isApiError(error) && error.kind).toBe('validation');
    expect(isApiError(error) && error.messages).toEqual([
      'email must be an email',
      'phone must be shorter than or equal to 30 characters',
    ]);
  });

  it('403 is forbidden', async () => {
    const error = await failure(api.create({ name: 'Forbidden' }));
    expect(isApiError(error) && error.kind).toBe('forbidden');
    expect(isApiError(error) && error.status).toBe(403);
  });

  it.each([
    ['Boom', 500],
    ['Busy', 503],
  ])('%s: %s is a server ApiError', async (name, status) => {
    const error = await failure(api.create({ name }));
    expect(isApiError(error) && error.kind).toBe('server');
    expect(isApiError(error) && error.status).toBe(status);
  });

  it('a request that is never answered is a timeout', async () => {
    hangs = true;
    const error = await failure(api.create({ name: 'Slow' }));
    hangs = false;
    expect(isApiError(error) && error.kind).toBe('timeout');
  });

  it('a server that is not there is a network error', async () => {
    const dead = await startServer(() => undefined);
    const url = dead.url;
    await dead.close();
    const lone = createClientsApi(createApiClient({ baseURL: url, timeoutMs: 1000 }));
    const error = await failure(lone.create({ name: 'Acme' }));
    expect(isApiError(error) && error.kind).toBe('network');
  });

  it('can be canceled while waiting, and an aborted signal sends nothing', async () => {
    hangs = true;
    const controller = new AbortController();
    const pending = failure(api.create({ name: 'Acme' }, controller.signal));
    setTimeout(() => controller.abort(), 30);
    const error = await pending;
    hangs = false;
    expect(isApiError(error) && error.kind).toBe('canceled');

    const before = server.requests.length;
    const aborted = new AbortController();
    aborted.abort();
    const again = await failure(api.create({ name: 'Acme' }, aborted.signal));
    expect(isApiError(again) && again.kind).toBe('canceled');
    expect(server.requests).toHaveLength(before);
  });
});

describe('createClientsApi.create with the signed-in client', () => {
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

  it('sends the Bearer token and the compacted body', async () => {
    const { h, api } = await signedIn();
    const created = await api.create({ name: ' Acme ', email: '', phone: '12345' });
    const request = fake.server.requests.at(-1);
    expect(request?.method).toBe('POST');
    expect(request?.url).toBe('/clients');
    expect(request?.headers.authorization).toBe('Bearer ' + h.tokens.getAccess());
    expect(created).toMatchObject({ id: 77, name: 'Acme', email: null, phone: '12345' });
  });

  it('401 without a session is unauthorized', async () => {
    const api = createClientsApi(createHarness(fake.server.url).client);
    const error = await failure(api.create({ name: 'Acme' }));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
  });

  it('an expired token: one refresh, the POST is repeated once with the same body and succeeds', async () => {
    const { api } = await signedIn();
    const before = fake.refreshCalls();
    fake.expireAccessTokens();
    const created = await api.create({ name: 'Acme', phone: '12345' });
    expect(created).toMatchObject({ name: 'Acme', phone: '12345' });
    expect(fake.refreshCalls() - before).toBe(1);
    const posts = fake.server.requests.filter((r) => r.method === 'POST' && r.url === '/clients');
    expect(posts).toHaveLength(2);
  });
});
