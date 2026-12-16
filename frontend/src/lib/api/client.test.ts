import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { ApiError, isApiError } from '@/lib/api/errors';
import {
  closedPortUrl,
  errorBody,
  sendJson,
  startServer,
  type TestServer,
} from '@/test/http-server';

let server: TestServer;

beforeAll(async () => {
  server = await startServer((req, res) => {
    const url = req.url ?? '';
    const status = /^\/status\/(\d+)/.exec(url);
    if (url === '/ok') return sendJson(res, 200, { hello: 'world' });
    if (url === '/created') return sendJson(res, 201, { id: 7 });
    if (url === '/empty') {
      res.writeHead(204);
      return res.end();
    }
    if (url === '/logout-text') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('true');
    }
    if (url === '/bad-validation')
      return sendJson(res, 400, errorBody(400, 'Bad Request', ['email must be an email', 'x']));
    if (url === '/unauthorized')
      return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
    if (url === '/forbidden') return sendJson(res, 403, errorBody(403, 'Forbidden', 'No access'));
    if (url === '/missing')
      return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
    if (url === '/conflict')
      return sendJson(res, 409, errorBody(409, 'Conflict', 'A WON deal cannot move to NEW'));
    if (url === '/unprocessable')
      return sendJson(res, 422, errorBody(422, 'Unprocessable Entity', ['bad']));
    if (url === '/boom')
      return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'Internal server error'));
    if (url === '/proxy-html') {
      res.writeHead(502, { 'Content-Type': 'text/html' });
      return res.end('<html><body>Bad Gateway nginx</body></html>');
    }
    if (url === '/foreign-json') return sendJson(res, 404, { detail: 'nope' });
    if (url === '/empty-500') {
      res.writeHead(500);
      return res.end();
    }
    if (url === '/hang') return; // never answers
    if (status) return sendJson(res, Number(status[1]), {});
    return sendJson(res, 200, { echo: req.headers });
  });
});

afterAll(async () => {
  await server.close();
});

const client = () => createApiClient({ baseURL: server.url, timeoutMs: 2000 });

async function fail(promise: Promise<unknown>): Promise<ApiError> {
  const outcome = await promise.then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(outcome, 'the request should reject with an ApiError').toBeInstanceOf(ApiError);
  if (!isApiError(outcome)) throw new Error('unreachable');
  return outcome;
}

describe('successful responses', () => {
  it('joins baseURL and path and returns the JSON body', async () => {
    const response = await client().get<{ hello: string }>('/ok');
    expect(response.status).toBe(200);
    expect(response.data).toEqual({ hello: 'world' });
  });

  it('keeps 201 and 204 as successes', async () => {
    expect((await client().post('/created', {})).status).toBe(201);
    const empty = await client().delete('/empty');
    expect(empty.status).toBe(204);
    expect(empty.data).toBe('');
  });

  it('parses the logout text "true" as the boolean', async () => {
    expect((await client().post('/logout-text')).data).toBe(true);
  });

  it('sends Accept: application/json and no cookies or Authorization', async () => {
    const { data } = await client().get<{ echo: Record<string, string> }>('/headers');
    expect(data.echo.accept).toContain('application/json');
    expect(data.echo.authorization).toBeUndefined();
    expect(data.echo.cookie).toBeUndefined();
  });
});

describe('backend errors become ApiError', () => {
  it('400 gives a validation error with every message', async () => {
    const error = await fail(client().get('/bad-validation'));
    expect(error.kind).toBe('validation');
    expect(error.status).toBe(400);
    expect(error.messages).toEqual(['email must be an email', 'x']);
    expect(error.message).toBe('email must be an email; x');
    expect(error.path).toBe('/x');
    expect(error.timestamp).toBe('2026-12-16T10:00:00.000Z');
  });

  it.each([
    ['/unauthorized', 'unauthorized', 401, 'Unauthorized'],
    ['/forbidden', 'forbidden', 403, 'No access'],
    ['/missing', 'not_found', 404, 'Client not found'],
    ['/conflict', 'conflict', 409, 'A WON deal cannot move to NEW'],
    ['/unprocessable', 'validation', 422, 'bad'],
  ])('%s -> %s', async (path, kind, status, message) => {
    const error = await fail(client().get(path));
    expect(error.kind).toBe(kind);
    expect(error.status).toBe(status);
    expect(error.message).toBe(message);
  });

  it('500 gives a server error with fixed text, not the backend text', async () => {
    const error = await fail(client().get('/boom'));
    expect(error.kind).toBe('server');
    expect(error.status).toBe(500);
    expect(error.message).not.toContain('Internal server error');
    expect(error.path).toBe('/x');
  });

  it('a proxy 502 with an HTML page is a server error and the HTML is not shown', async () => {
    const error = await fail(client().get('/proxy-html'));
    expect(error.kind).toBe('server');
    expect(error.status).toBe(502);
    expect(error.message).not.toContain('nginx');
    expect(error.messages).toEqual([]);
  });

  it('a JSON body of another shape falls back to the status text', async () => {
    const error = await fail(client().get('/foreign-json'));
    expect(error.kind).toBe('not_found');
    expect(error.message).toBe('The requested item was not found.');
  });

  it('an empty error body does not break the mapping', async () => {
    const error = await fail(client().get('/empty-500'));
    expect(error.kind).toBe('server');
  });

  it('other 4xx statuses are client_error', async () => {
    expect((await fail(client().get('/status/429'))).kind).toBe('client_error');
    expect((await fail(client().get('/status/413'))).kind).toBe('client_error');
  });
});

describe('failures without a response', () => {
  it('a refused connection is a network error', async () => {
    const dead = createApiClient({ baseURL: await closedPortUrl(), timeoutMs: 2000 });
    const error = await fail(dead.get('/ok'));
    expect(error.kind).toBe('network');
    expect(error.status).toBeUndefined();
  });

  it('no answer within the timeout is a timeout error', async () => {
    const slow = createApiClient({ baseURL: server.url, timeoutMs: 100 });
    const error = await fail(slow.get('/hang'));
    expect(error.kind).toBe('timeout');
  });

  it('an aborted request is canceled', async () => {
    const controller = new AbortController();
    const pending = fail(client().get('/hang', { signal: controller.signal }));
    setTimeout(() => controller.abort(), 50);
    expect((await pending).kind).toBe('canceled');
  });
});

describe('no AxiosError and no secrets leak', () => {
  it('every failure above is an ApiError (checked by fail) and keeps the cause', async () => {
    const error = await fail(client().get('/missing'));
    expect(error).toBeInstanceOf(ApiError);
    expect(error.cause).toBeDefined();
  });

  it('JSON.stringify of an ApiError leaves out the cause and the request config', async () => {
    const authed = createApiClient({ baseURL: server.url, timeoutMs: 2000 });
    const error = await fail(
      authed.get('/missing', { headers: { Authorization: 'Bearer secret-token-123' } }),
    );
    const text = JSON.stringify(error);
    expect(text).not.toContain('secret-token-123');
    expect(text).not.toContain('Authorization');
    expect(text).not.toContain('cause');
    // toJSON also adds the non-enumerable name and message, which plain Error serialization drops.
    expect(JSON.parse(text)).toMatchObject({ name: 'ApiError', message: 'Client not found' });
  });
});
