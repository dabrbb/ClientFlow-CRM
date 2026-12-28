import type { IncomingMessage, ServerResponse } from 'node:http';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

export const TEST_EMAIL = 'ann@example.com';
export const TEST_PASSWORD = 'secret-password';
/** The one open invitation of the fake API. */
export const TEST_INVITATION = 'open-link';

export type RefreshMode = 'ok' | '401' | '404' | '503' | 'garbage';

export interface FakeAuthApi {
  server: TestServer;
  /** Current valid refresh token; null after logout. */
  refreshToken: () => string | null;
  /** How many times POST /auth/refresh was called, whatever the answer. */
  refreshCalls: () => number;
  logoutCalls: () => number;
  /** Makes every issued access token invalid, like waiting out its lifetime. */
  expireAccessTokens: () => void;
  setRefreshMode: (mode: RefreshMode) => void;
  setRefreshDelay: (ms: number) => void;
  /** Pretends another device signed in: the current refresh token stops working. */
  rotateElsewhere: () => void;
  close: () => Promise<void>;
}

function refreshCookie(req: IncomingMessage): string | null {
  return /cf_refresh=([^;]+)/.exec(req.headers.cookie ?? '')?.[1] ?? null;
}

function bearer(req: IncomingMessage): string {
  return /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

// A small stand-in for the real auth endpoints with the same rotation rules: a refresh token works
// once, a newer sign-in or refresh replaces it, and logout kills it.
export async function startFakeAuthApi(): Promise<FakeAuthApi> {
  let counter = 0;
  let currentRefresh: string | null = null;
  const validAccess = new Set<string>();
  let refreshCalls = 0;
  let logoutCalls = 0;
  let refreshMode: RefreshMode = 'ok';
  let refreshDelay = 0;

  const issue = (res?: ServerResponse) => {
    counter += 1;
    const accessToken = `access-${counter}`;
    const refreshToken = `refresh-${counter}`;
    validAccess.add(accessToken);
    currentRefresh = refreshToken;
    res?.setHeader('Set-Cookie', `cf_refresh=${refreshToken}; Path=/auth; HttpOnly`);
    return { accessToken };
  };
  const authorized = (req: IncomingMessage) => validAccess.has(bearer(req));

  const server = await startServer((req, res) => {
    void (async () => {
      const url = req.url ?? '';

      if (req.method === 'POST' && url === '/auth/login') {
        const body = await readJson(req);
        if (body.email === TEST_EMAIL && body.password === TEST_PASSWORD) {
          return sendJson(res, 200, issue(res));
        }
        return sendJson(
          res,
          401,
          errorBody(401, 'Unauthorized', 'Your email or password is incorrect'),
        );
      }

      if (req.method === 'POST' && url.startsWith('/auth/invitation/')) {
        const body = await readJson(req);
        if (body.token !== TEST_INVITATION)
          return sendJson(res, 404, errorBody(404, 'Not Found', 'This invitation does not work'));
        return url.endsWith('/check')
          ? sendJson(res, 200, { email: TEST_EMAIL, role: 'MANAGER', expiresAt: '2027-01-04' })
          : sendJson(res, 201, { ...issue(res), user: { id: 1, email: TEST_EMAIL } });
      }

      if (req.method === 'POST' && url === '/auth/refresh') {
        refreshCalls += 1;
        if (refreshDelay > 0) await new Promise((r) => setTimeout(r, refreshDelay));
        if (refreshMode === '401')
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        if (refreshMode === '404')
          return sendJson(res, 404, errorBody(404, 'Not Found', 'User not found'));
        if (refreshMode === '503') {
          res.writeHead(503, { 'Content-Type': 'text/html' });
          return res.end('<html>Service Unavailable</html>');
        }
        if (refreshMode === 'garbage') return sendJson(res, 200, { hello: 'world' });
        if (currentRefresh === null || refreshCookie(req) !== currentRefresh) {
          return sendJson(res, 403, errorBody(403, 'Forbidden', 'Access denied'));
        }
        return sendJson(res, 200, issue(res));
      }

      if (req.method === 'POST' && url === '/auth/logout') {
        logoutCalls += 1;
        const cookie = refreshCookie(req);
        if (!authorized(req) && cookie === null)
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        if (authorized(req) || cookie === currentRefresh) currentRefresh = null;
        res.setHeader(
          'Set-Cookie',
          'cf_refresh=; Path=/auth; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
        );
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('true');
      }

      if (req.method === 'GET' && url === '/users/me') {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        return sendJson(res, 200, {
          id: 1,
          name: 'Ann',
          email: TEST_EMAIL,
          role: 'MANAGER',
          createdAt: '2026-12-01T00:00:00.000Z',
        });
      }

      // Judges the token on arrival but answers late, like a request that was in flight while a
      // refresh happened.
      if (url === '/slow') {
        const allowed = authorized(req);
        await new Promise((r) => setTimeout(r, 150));
        return allowed
          ? sendJson(res, 200, { ok: true })
          : sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
      }

      // Like POST /clients: needs a token, answers 201 with the client built from the body.
      if (req.method === 'POST' && url === '/clients') {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        let raw = '';
        for await (const chunk of req) raw += String(chunk);
        const body = JSON.parse(raw) as { name: string; email?: string; phone?: string };
        return sendJson(res, 201, {
          id: 77,
          name: body.name,
          email: body.email ?? null,
          phone: body.phone ?? null,
          status: 'LEAD',
          deletedAt: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          userId: 1,
        });
      }

      // Like POST /clients/:id/claim: 404 for id 404, 409 for id 409, 500 for id 500, else 201.
      const claimParts = url.split('/');
      const isClaim =
        claimParts.length === 4 && claimParts[1] === 'clients' && claimParts[3] === 'claim';
      if (req.method === 'POST' && isClaim) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const id = claimParts[2];
        if (!Array.from(id).every((ch) => ch >= '0' && ch <= '9')) {
          return sendJson(
            res,
            400,
            errorBody(400, 'Bad Request', 'Validation failed (numeric string is expected)'),
          );
        }
        if (id === '404')
          return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
        if (id === '409') {
          return sendJson(
            res,
            409,
            errorBody(409, 'Conflict', 'This client is already assigned to a manager'),
          );
        }
        if (id === '500')
          return sendJson(
            res,
            500,
            errorBody(500, 'Internal Server Error', 'Internal server error'),
          );
        return sendJson(res, 201, {
          id: Number(id),
          name: 'Taken Ltd',
          email: null,
          phone: null,
          status: 'LEAD',
          deletedAt: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          userId: 1,
        });
      }

      // Like DELETE /clients/:id (archive): 404 for id 404, 403 for id 403, 500 for id 500, else 204.
      const archiveOf = /^\/clients\/([0-9]+)$/.exec(url);
      if (req.method === 'DELETE' && archiveOf) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const id = Number(archiveOf[1]);
        if (id === 404) return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
        if (id === 403)
          return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden resource'));
        if (id === 500)
          return sendJson(
            res,
            500,
            errorBody(500, 'Internal Server Error', 'Internal server error'),
          );
        res.statusCode = 204;
        return res.end();
      }

      // Like POST /clients/:id/restore: 404 for id 404, 409 (not archived) for id 409, 403 for id 403,
      // 500 for id 500, else 201 with the card.
      const restoreOf = /^\/clients\/([0-9]+)\/restore$/.exec(url);
      if (req.method === 'POST' && restoreOf) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const id = Number(restoreOf[1]);
        if (id === 404) return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
        if (id === 409)
          return sendJson(res, 409, errorBody(409, 'Conflict', 'This client is not archived'));
        if (id === 403)
          return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden resource'));
        if (id === 500)
          return sendJson(
            res,
            500,
            errorBody(500, 'Internal Server Error', 'Internal server error'),
          );
        return sendJson(res, 201, {
          id,
          name: 'Restored Ltd',
          email: null,
          phone: null,
          status: 'ACTIVE',
          deletedAt: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          userId: 1,
        });
      }

      // Like GET /clients/archived: only page and limit exist, anything else is a 400.
      if (url.startsWith('/clients/archived')) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const query = new URL(url, 'http://x').searchParams;
        const unknown = [...query.keys()].filter((key) => key !== 'page' && key !== 'limit');
        if (unknown.length > 0) {
          return sendJson(
            res,
            400,
            errorBody(
              400,
              'Bad Request',
              unknown.map((key) => `property ${key} should not exist`),
            ),
          );
        }
        return sendJson(res, 200, {
          data: [],
          meta: {
            page: Number(query.get('page') ?? 1),
            limit: Number(query.get('limit') ?? 10),
            total: 0,
            pages: 0,
          },
        });
      }

      // Like GET /clients/pool: only page and limit exist, anything else is a 400.
      if (url.startsWith('/clients/pool')) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const query = new URL(url, 'http://x').searchParams;
        const unknown = [...query.keys()].filter((key) => key !== 'page' && key !== 'limit');
        if (unknown.length > 0) {
          return sendJson(
            res,
            400,
            errorBody(
              400,
              'Bad Request',
              unknown.map((key) => `property ${key} should not exist`),
            ),
          );
        }
        return sendJson(res, 200, {
          data: [],
          meta: {
            page: Number(query.get('page') ?? 1),
            limit: Number(query.get('limit') ?? 10),
            total: 0,
            pages: 0,
          },
        });
      }

      // Like PATCH /clients/:id: 404 for id 404, 403 for id 403, 500 for id 500, 400 for an empty
      // body or a name/email the API would refuse, else the client with the given fields applied.
      const patched = /^\/clients\/([0-9]+)$/.exec(url);
      if (req.method === 'PATCH' && patched) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        let raw = '';
        for await (const chunk of req) raw += String(chunk);
        const id = patched[1] ?? '';
        if (id === '404')
          return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
        if (id === '403') return sendJson(res, 403, errorBody(403, 'Forbidden', 'Forbidden'));
        if (id === '500')
          return sendJson(
            res,
            500,
            errorBody(500, 'Internal Server Error', 'Internal server error'),
          );
        const body = JSON.parse(raw || '{}') as { name?: string; email?: string | null };
        if (Object.keys(body).length === 0) {
          return sendJson(
            res,
            400,
            errorBody(400, 'Bad Request', 'Request body must contain at least one field to update'),
          );
        }
        if (typeof body.name === 'string' && body.name.length < 2) {
          return sendJson(
            res,
            400,
            errorBody(400, 'Bad Request', ['name must be longer than or equal to 2 characters']),
          );
        }
        return sendJson(res, 200, {
          id: Number(id),
          name: 'Detail Ltd',
          email: 'old@detail.com',
          phone: '+34 600 000 000',
          status: 'LEAD',
          deletedAt: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-09T00:00:00.000Z',
          userId: 1,
          ...body,
        });
      }

      // Like GET /users/colleagues: any signed-in user, id, name and role only.
      if (req.method === 'GET' && url === '/users/colleagues') {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        return sendJson(res, 200, [
          { id: 3, name: 'Anna Petrova', role: 'MANAGER' },
          { id: 4, name: 'Boris Ivanov', role: 'MANAGER' },
          { id: 1, name: 'Root Admin', role: 'ADMIN' },
        ]);
      }

      // Like POST /clients/:id/managers: 404 for client 404 or user 404, 409 for user 409, 500 for
      // user 500, 400 for a userId that is not a positive whole number, else 201 with the new link.
      const addTo = /^\/clients\/([0-9]+)\/managers$/.exec(url);
      if (req.method === 'POST' && addTo) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        let raw = '';
        for await (const chunk of req) raw += String(chunk);
        const body = JSON.parse(raw || '{}') as { userId?: unknown };
        const userId = body.userId;
        if (typeof userId !== 'number' || !Number.isInteger(userId) || userId < 1) {
          return sendJson(
            res,
            400,
            errorBody(400, 'Bad Request', ['userId must be a positive number']),
          );
        }
        if (addTo[1] === '404' || userId === 404)
          return sendJson(res, 404, errorBody(404, 'Not Found', 'User not found'));
        if (userId === 409)
          return sendJson(
            res,
            409,
            errorBody(409, 'Conflict', 'This user is already assigned to the client'),
          );
        if (userId === 500)
          return sendJson(
            res,
            500,
            errorBody(500, 'Internal Server Error', 'Internal server error'),
          );
        return sendJson(res, 201, {
          id: userId,
          name: 'Added User',
          role: 'MANAGER',
          assignedAt: '2026-12-10T00:00:00.000Z',
        });
      }

      // Like DELETE /clients/:id/managers/:userId: 404 for client 404 or user 404, 409 (open tasks)
      // for user 409, 500 for user 500, else 204.
      const removeFrom = /^\/clients\/([0-9]+)\/managers\/([0-9]+)$/.exec(url);
      if (req.method === 'DELETE' && removeFrom) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const userId = Number(removeFrom[2]);
        if (removeFrom[1] === '404' || userId === 404)
          return sendJson(
            res,
            404,
            errorBody(404, 'Not Found', 'This user is not assigned to the client'),
          );
        if (userId === 409)
          return sendJson(
            res,
            409,
            errorBody(
              409,
              'Conflict',
              'This manager still has 2 open tasks on this client. Hand them to another manager or close them first',
            ),
          );
        if (userId === 500)
          return sendJson(
            res,
            500,
            errorBody(500, 'Internal Server Error', 'Internal server error'),
          );
        res.statusCode = 204;
        return res.end();
      }

      // Like GET /clients/:id/managers: 404 for id 404, 500 for id 500, [] for id 1 (the pool), else two.
      const managersOf = /^\/clients\/([^/?]+)\/managers$/.exec(url);
      if (req.method === 'GET' && managersOf) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const id = managersOf[1] ?? '';
        if (!Array.from(id).every((ch) => ch >= '0' && ch <= '9')) {
          return sendJson(
            res,
            400,
            errorBody(400, 'Bad Request', 'Validation failed (numeric string is expected)'),
          );
        }
        if (id === '404')
          return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
        if (id === '500')
          return sendJson(
            res,
            500,
            errorBody(500, 'Internal Server Error', 'Internal server error'),
          );
        return sendJson(
          res,
          200,
          id === '1'
            ? []
            : [
                {
                  id: 3,
                  name: 'Anna Petrova',
                  role: 'MANAGER',
                  assignedAt: '2026-12-01T00:00:00.000Z',
                },
                {
                  id: 1,
                  name: 'Root Admin',
                  role: 'ADMIN',
                  assignedAt: '2026-12-02T00:00:00.000Z',
                },
              ],
        );
      }

      // Like GET /clients/:id: 400 for a non-numeric id, 404 for id 404, 500 for id 500, else a client.
      const oneClient = /^\/clients\/([^/?]+)$/.exec(url);
      if (req.method === 'GET' && oneClient) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const id = oneClient[1] ?? '';
        if (!Array.from(id).every((ch) => ch >= '0' && ch <= '9')) {
          return sendJson(
            res,
            400,
            errorBody(400, 'Bad Request', 'Validation failed (numeric string is expected)'),
          );
        }
        if (id === '404')
          return sendJson(res, 404, errorBody(404, 'Not Found', 'Client not found'));
        if (id === '500')
          return sendJson(
            res,
            500,
            errorBody(500, 'Internal Server Error', 'Internal server error'),
          );
        return sendJson(res, 200, {
          id: Number(id),
          name: 'Detail Ltd',
          email: null,
          phone: null,
          status: 'LEAD',
          deletedAt: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          userId: 1,
        });
      }

      // Like GET /clients: answers 400 for a limit the real API would refuse.
      if (url.startsWith('/clients')) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        const query = new URL(url, 'http://x').searchParams;
        const limit = query.get('limit');
        if (limit !== null && !(Number(limit) >= 1 && Number(limit) <= 100)) {
          return sendJson(
            res,
            400,
            errorBody(400, 'Bad Request', ['limit must not be greater than 100']),
          );
        }
        return sendJson(res, 200, {
          data: [],
          meta: {
            page: Number(query.get('page') ?? 1),
            limit: Number(limit ?? 10),
            total: 0,
            pages: 0,
          },
        });
      }

      if (url.startsWith('/data')) {
        if (!authorized(req))
          return sendJson(res, 401, errorBody(401, 'Unauthorized', 'Unauthorized'));
        if (url === '/data/forbidden') return sendJson(res, 403, errorBody(403, 'Forbidden', 'No'));
        return sendJson(res, 200, { ok: true, url });
      }

      return sendJson(res, 404, errorBody(404, 'Not Found', `Cannot ${req.method} ${url}`));
    })();
  });

  return {
    server,
    refreshToken: () => currentRefresh,
    refreshCalls: () => refreshCalls,
    logoutCalls: () => logoutCalls,
    expireAccessTokens: () => validAccess.clear(),
    setRefreshMode: (mode) => {
      refreshMode = mode;
    },
    setRefreshDelay: (ms) => {
      refreshDelay = ms;
    },
    rotateElsewhere: () => {
      issue();
    },
    close: () => server.close(),
  };
}
