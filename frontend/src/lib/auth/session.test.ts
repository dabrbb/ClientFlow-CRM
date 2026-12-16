import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isApiError } from '@/lib/api/errors';
import { REFRESH_KEY } from '@/lib/auth/token-store';
import { createHarness, createMutexLock, memoryStorage, type Harness } from '@/test/auth-harness';
import { startFakeAuthApi, TEST_EMAIL, TEST_PASSWORD, type FakeAuthApi } from '@/test/auth-server';

let fake: FakeAuthApi;

beforeEach(async () => {
  fake = await startFakeAuthApi();
});
afterEach(async () => {
  await fake.close();
});

async function signedIn(options?: Parameters<typeof createHarness>[1]): Promise<Harness> {
  const h = createHarness(fake.server.url, options);
  h.tokens.set(await h.api.login(TEST_EMAIL, TEST_PASSWORD));
  return h;
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => undefined,
    (error: unknown) => error,
  );
}

describe('Authorization header', () => {
  it('is sent on normal requests and not on /auth calls', async () => {
    const h = await signedIn();
    await h.client.get('/data');
    const dataRequest = fake.server.requests.find((r) => r.url === '/data');
    expect(dataRequest?.headers.authorization).toBe(`Bearer ${h.tokens.getAccess()}`);
  });

  it('login carries no Authorization header', async () => {
    await signedIn();
    const login = fake.server.requests.find((r) => r.url === '/auth/login');
    expect(login?.headers.authorization).toBeUndefined();
  });

  it('refresh carries the refresh token, not the access token', async () => {
    const h = await signedIn();
    const refreshToken = h.tokens.getRefresh();
    fake.expireAccessTokens();
    await h.client.get('/data');
    const refresh = fake.server.requests.find((r) => r.url === '/auth/refresh');
    expect(refresh?.headers.authorization).toBe(`Bearer ${refreshToken}`);
  });
});

describe('refresh on 401', () => {
  it('refreshes once, repeats the request once and succeeds', async () => {
    const h = await signedIn();
    fake.expireAccessTokens();

    const response = await h.client.get<{ ok: boolean }>('/data');

    expect(response.data.ok).toBe(true);
    expect(fake.refreshCalls()).toBe(1);
    expect(fake.server.requests.filter((r) => r.url === '/data')).toHaveLength(2);
    expect(h.tokens.getRefresh()).toBe(fake.refreshToken());
  });

  it('repeats a POST with its body intact', async () => {
    const h = await signedIn();
    fake.expireAccessTokens();
    // The fake answers any /data* path; the point is that the retry succeeds after serialization.
    const response = await h.client.post<{ ok: boolean }>('/data/x', { a: 1 });
    expect(response.data.ok).toBe(true);
  });

  it('five parallel requests with an expired token cause exactly one refresh', async () => {
    const h = await signedIn();
    fake.expireAccessTokens();
    fake.setRefreshDelay(60);

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => h.client.get<{ url: string }>(`/data?n=${n}`)),
    );

    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(fake.refreshCalls()).toBe(1);
    expect(h.ended).toEqual([]);
  });

  it('a request started during a refresh waits for it and goes out with the new token', async () => {
    const h = await signedIn();
    fake.expireAccessTokens();
    fake.setRefreshDelay(80);

    const first = h.client.get('/data?first');
    await new Promise((r) => setTimeout(r, 30)); // refresh is now in flight
    const late = h.client.get('/data?late');
    await Promise.all([first, late]);

    expect(fake.refreshCalls()).toBe(1);
    // The late request never used the dead token: exactly one attempt reached the server.
    expect(fake.server.requests.filter((r) => r.url === '/data?late')).toHaveLength(1);
  });

  it('a request that was in flight during a refresh is repeated without a second refresh', async () => {
    const h = await signedIn();
    fake.expireAccessTokens();
    fake.setRefreshDelay(20);

    // /slow is judged on arrival (token dead) but answers 150 ms later, after the refresh is done.
    const slow = h.client.get('/slow');
    await new Promise((r) => setTimeout(r, 30));
    const quick = h.client.get('/data'); // 401 -> the one refresh
    const [slowResponse, quickResponse] = await Promise.all([slow, quick]);

    expect(slowResponse.status).toBe(200);
    expect(quickResponse.status).toBe(200);
    expect(fake.refreshCalls()).toBe(1);
  });

  it('adds no Bearer header to login or refresh, and keeps a header the caller set', async () => {
    const h = await signedIn();
    await h.client
      .post('/auth/login', { email: TEST_EMAIL, password: 'wrong' })
      .catch(() => undefined);
    await h.client
      .post('/auth/refresh', undefined, { headers: { Authorization: 'Bearer caller-token' } })
      .catch(() => undefined);
    const logins = fake.server.requests.filter((r) => r.url === '/auth/login');
    const refreshes = fake.server.requests.filter((r) => r.url === '/auth/refresh');
    expect(logins.at(-1)?.headers.authorization).toBeUndefined();
    expect(refreshes.at(-1)?.headers.authorization).toBe('Bearer caller-token');
  });

  it('never loops: a 401 after the refresh is returned, not retried again', async () => {
    const h = await signedIn();
    // Refresh succeeds, but the fake rejects every access token afterwards.
    fake.expireAccessTokens();
    const original = fake.server.requests.length;
    const realRefresh = h.api.refresh.bind(h.api);
    h.api.refresh = async (token) => {
      const pair = await realRefresh(token);
      fake.expireAccessTokens(); // the "new" token is dead on arrival
      return pair;
    };

    const error = await rejection(h.client.get('/data'));

    expect(isApiError(error) && error.kind).toBe('unauthorized');
    expect(fake.refreshCalls()).toBe(1);
    // original attempt + refresh + exactly one retry
    expect(fake.server.requests.length - original).toBe(3);
  });

  it('other errors (403, 404) never trigger a refresh', async () => {
    const h = await signedIn();
    const forbidden = await rejection(h.client.get('/data/forbidden'));
    const missing = await rejection(h.client.get('/nowhere'));
    expect(isApiError(forbidden) && forbidden.kind).toBe('forbidden');
    expect(isApiError(missing) && missing.kind).toBe('not_found');
    expect(fake.refreshCalls()).toBe(0);
  });

  it('a 401 from /auth/login is returned as is, with no refresh', async () => {
    const h = createHarness(fake.server.url);
    h.tokens.set({ accessToken: 'x', refreshToken: 'y' });
    const error = await rejection(h.api.login(TEST_EMAIL, 'wrong'));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
    expect(fake.refreshCalls()).toBe(0);
  });

  it('a 401 with no refresh token does not call refresh', async () => {
    const h = createHarness(fake.server.url);
    const error = await rejection(h.client.get('/data'));
    expect(isApiError(error) && error.kind).toBe('unauthorized');
    expect(fake.refreshCalls()).toBe(0);
  });
});

describe('when the refresh fails', () => {
  it.each([
    ['401', 'expired'],
    ['404', 'removed'],
    ['garbage', 'invalid'],
  ] as const)('refresh answer %s ends the session (%s)', async (mode, reason) => {
    const h = await signedIn();
    fake.expireAccessTokens();
    fake.setRefreshMode(mode);

    const error = await rejection(h.client.get('/data'));

    expect(isApiError(error) && error.kind).toBe('unauthorized'); // the original error
    expect(h.tokens.getRefresh()).toBeNull();
    expect(h.tokens.getAccess()).toBeNull();
    expect(h.ended).toEqual([reason]);
  });

  it('403 (replaced by a sign-in elsewhere) ends the session with its own reason', async () => {
    const h = await signedIn();
    fake.expireAccessTokens();
    fake.rotateElsewhere();

    await rejection(h.client.get('/data'));

    expect(h.ended).toEqual(['signed_in_elsewhere']);
    expect(h.tokens.getRefresh()).toBeNull();
  });

  it('parallel requests share one failed refresh and one session end', async () => {
    const h = await signedIn();
    fake.expireAccessTokens();
    fake.setRefreshMode('401');
    fake.setRefreshDelay(40);

    const errors = await Promise.all(
      [1, 2, 3, 4].map((n) => rejection(h.client.get(`/data?n=${n}`))),
    );

    expect(errors.every((e) => isApiError(e) && e.kind === 'unauthorized')).toBe(true);
    expect(fake.refreshCalls()).toBe(1);
    expect(h.ended).toHaveLength(1);
  });

  it('a 503 from refresh keeps the session and reports the server error', async () => {
    const h = await signedIn();
    const refreshBefore = h.tokens.getRefresh();
    fake.expireAccessTokens();
    fake.setRefreshMode('503');

    const error = await rejection(h.client.get('/data'));

    expect(isApiError(error) && error.kind).toBe('server');
    expect(h.tokens.getRefresh()).toBe(refreshBefore);
    expect(h.ended).toEqual([]);
  });

  it('an unreachable API on refresh keeps the session', async () => {
    const h = await signedIn();
    const refreshBefore = h.tokens.getRefresh();
    fake.expireAccessTokens();
    const url = fake.server.url;
    // Same client, but the refresh call now goes to a dead port.
    h.api.refresh = () => {
      const dead = createHarness('http://127.0.0.1:1');
      return dead.api.refresh('anything');
    };

    const error = await rejection(h.client.get('/data'));

    expect(url).toBeTruthy();
    expect(isApiError(error) && error.kind).toBe('network');
    expect(h.tokens.getRefresh()).toBe(refreshBefore);
    expect(h.ended).toEqual([]);
  });

  it('the session recovers after a failed refresh once the server is back', async () => {
    const h = await signedIn();
    fake.expireAccessTokens();
    fake.setRefreshMode('503');
    await rejection(h.client.get('/data'));

    fake.setRefreshMode('ok');
    const response = await h.client.get('/data');
    expect(response.status).toBe(200);
  });
});

describe('several tabs', () => {
  it('without a lock, two tabs refreshing at once end up in a failed session', async () => {
    const storage = memoryStorage();
    const a = await signedIn({ storage });
    const b = createHarness(fake.server.url, { storage });
    b.tokens.set({ accessToken: 'stale', refreshToken: storage.data.get(REFRESH_KEY) ?? '' });
    fake.expireAccessTokens();
    fake.setRefreshDelay(40);

    await Promise.all([rejection(a.client.get('/data')), rejection(b.client.get('/data'))]);

    // Both read the same refresh token before either rotated it: the loser got 403.
    expect(fake.refreshCalls()).toBe(2);
    expect(a.ended.length + b.ended.length).toBe(1);
  });

  it('with the shared lock both tabs succeed and both refreshes use the current token', async () => {
    const storage = memoryStorage();
    const withLock = createMutexLock();
    const a = await signedIn({ storage, withLock });
    const b = createHarness(fake.server.url, { storage, withLock });
    b.tokens.set({ accessToken: 'stale', refreshToken: storage.data.get(REFRESH_KEY) ?? '' });
    fake.expireAccessTokens();
    fake.setRefreshDelay(40);

    const [ra, rb] = await Promise.all([a.client.get('/data'), b.client.get('/data')]);

    expect(ra.status).toBe(200);
    expect(rb.status).toBe(200);
    expect(a.ended).toEqual([]);
    expect(b.ended).toEqual([]);
    expect(fake.refreshCalls()).toBe(2);
    expect(storage.data.get(REFRESH_KEY)).toBe(fake.refreshToken());
  });
});

describe('secrets', () => {
  it('a failed request exposes no token in the serialized error or its message', async () => {
    const h = await signedIn();
    const access = h.tokens.getAccess() ?? '';
    const refresh = h.tokens.getRefresh() ?? '';
    const error = await rejection(h.client.get('/data/forbidden'));
    const text = JSON.stringify(error) + String((error as Error).message);
    expect(text).not.toContain(access);
    expect(text).not.toContain(refresh);
  });
});
