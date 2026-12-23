import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createDealsApi } from '@/lib/api/endpoints/deals';
import { isApiError } from '@/lib/api/errors';
import { deal } from '@/test/fixtures';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

let server: TestServer;
let api: ReturnType<typeof createDealsApi>;

beforeAll(async () => {
  server = await startServer((req, res) => {
    const url = new URL(req.url ?? '', 'http://x');
    switch (url.pathname) {
      case '/deals':
        return sendJson(res, 200, [deal({ id: 1 }), deal({ id: 2, stage: 'WON' })]);
      case '/forbidden':
        return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden resource'));
      default:
        return sendJson(res, 404, errorBody(404, 'Not Found', 'no'));
    }
  });
  api = createDealsApi(createApiClient({ baseURL: server.url, timeoutMs: 2000 }));
});
afterAll(() => server.close());

describe('dealsApi.list', () => {
  it('reads GET /deals with no query: the API has no paging or filter to send', async () => {
    const deals = await api.list();
    expect(deals.map((d) => d.id)).toEqual([1, 2]);
    const request = server.requests.at(-1);
    expect(request?.method).toBe('GET');
    expect(new URL(request?.url ?? '', 'http://x').pathname).toBe('/deals');
    expect(new URL(request?.url ?? '', 'http://x').search).toBe('');
  });

  it('a request can be canceled with its signal', async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await api.list(controller.signal).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.kind).toBe('canceled');
  });
});
