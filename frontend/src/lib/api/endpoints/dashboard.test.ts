import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDashboardApi } from '@/lib/api/endpoints/dashboard';
import { createApiClient } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

let server: TestServer;
let api: ReturnType<typeof createDashboardApi>;

const totals = {
  clients: 1,
  activeDeals: 2,
  wonDeals: 3,
  lostDeals: 4,
  tasksToday: 5,
  revenue: 6.5,
};

beforeAll(async () => {
  server = await startServer((req, res) => {
    const url = new URL(req.url ?? '', 'http://x');
    switch (url.pathname) {
      case '/dashboard':
        return sendJson(res, 200, totals);
      case '/deals':
        return sendJson(res, 200, [{ id: 1 }]);
      case '/tasks':
        return sendJson(res, 200, [{ id: 2 }]);
      case '/clients':
        return sendJson(res, 200, {
          data: [{ id: 3 }],
          meta: { page: 1, limit: 5, total: 9, pages: 2 },
        });
      case '/clients/pool':
        return sendJson(res, 200, { data: [], meta: { page: 1, limit: 1, total: 4, pages: 4 } });
      case '/activity':
        return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden resource'));
      case '/slow':
        return; // never answers
      default:
        return sendJson(res, 404, errorBody(404, 'Not Found', 'no'));
    }
  });
  api = createDashboardApi(createApiClient({ baseURL: server.url, timeoutMs: 2000 }));
});
afterAll(() => server.close());

const lastUrl = () => new URL(server.requests.at(-1)?.url ?? '', 'http://x');

describe('dashboard API calls', () => {
  it('getTotals reads /dashboard', async () => {
    expect(await api.getTotals()).toEqual(totals);
    expect(lastUrl().pathname).toBe('/dashboard');
  });

  it('getDeals and getMyTasks send the right query', async () => {
    expect(await api.getDeals()).toEqual([{ id: 1 }]);
    expect(lastUrl().search).toBe('');
    expect(await api.getMyTasks()).toEqual([{ id: 2 }]);
    expect(lastUrl().search).toBe('?mine=true');
  });

  it('getRecentClients asks for the 5 newest', async () => {
    const page = await api.getRecentClients();
    expect(page.meta.total).toBe(9);
    expect(Object.fromEntries(lastUrl().searchParams)).toEqual({
      limit: '5',
      sort: 'createdAt',
      order: 'desc',
    });
  });

  it('getPoolTotal asks for one row and returns only the total', async () => {
    expect(await api.getPoolTotal()).toBe(4);
    expect(lastUrl().pathname).toBe('/clients/pool');
    expect(lastUrl().search).toBe('?limit=1');
  });

  it('getRecentActivity asks for 5 and surfaces a 403 as an ApiError', async () => {
    const error = await api.getRecentActivity().then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.kind).toBe('forbidden');
    expect(lastUrl().search).toBe('?limit=5');
  });

  it('a request can be canceled with its signal', async () => {
    const controller = new AbortController();
    const hang = createApiClient({ baseURL: server.url, timeoutMs: 5000 }).get('/slow', {
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 30);
    const error = await hang.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.kind).toBe('canceled');
  });
});
