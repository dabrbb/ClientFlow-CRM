import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, isApiError } from '@/lib/api/errors';
import { ACCOUNT_READY_NOTICE, OTHER_TAB_NOTICE, SESSION_NOTICES } from '@/lib/auth/auth-store';
import { SESSION_KEY } from '@/lib/auth/token-store';
import { createHarness, memoryStorage } from '@/test/auth-harness';
import {
  startFakeAuthApi,
  TEST_EMAIL,
  TEST_INVITATION,
  TEST_PASSWORD,
  type FakeAuthApi,
} from '@/test/auth-server';

let fake: FakeAuthApi;
beforeEach(async () => {
  fake = await startFakeAuthApi();
});
afterEach(async () => {
  await fake.close();
});

describe('bootstrap', () => {
  it('without a session the user is anonymous, with no request', async () => {
    const h = createHarness(fake.server.url);
    await h.store.bootstrap();
    await h.store.whenReady();
    expect(h.store.getState()).toEqual({ status: 'anonymous', user: null, notice: null });
    expect(fake.server.requests).toHaveLength(0);
  });

  it('with a valid refresh cookie it restores the user', async () => {
    const storage = memoryStorage();
    const first = createHarness(fake.server.url, { storage });
    await first.store.signIn(TEST_EMAIL, TEST_PASSWORD);

    const reloaded = createHarness(fake.server.url, { storage }); // new page: no access token
    expect(reloaded.store.getState().status).toBe('loading');
    await reloaded.store.bootstrap();

    expect(reloaded.store.getState().status).toBe('authenticated');
    expect(reloaded.store.getState().user?.email).toBe(TEST_EMAIL);
    expect(reloaded.tokens.getAccess()).not.toBeNull();
  });

  it('a dead refresh cookie ends in anonymous with an explanation', async () => {
    const storage = memoryStorage({ [SESSION_KEY]: 'active' }, 'garbage-token');
    const h = createHarness(fake.server.url, { storage });
    await h.store.bootstrap();
    expect(h.store.getState()).toMatchObject({
      status: 'anonymous',
      notice: SESSION_NOTICES.signed_in_elsewhere,
    });
    expect(storage.data.has(SESSION_KEY)).toBe(false);
  });

  it('an unreachable server keeps the session and reports "unavailable", then retry works', async () => {
    const storage = memoryStorage();
    const first = createHarness(fake.server.url, { storage });
    await first.store.signIn(TEST_EMAIL, TEST_PASSWORD);

    fake.setRefreshMode('503');
    const reloaded = createHarness(fake.server.url, { storage });
    await reloaded.store.bootstrap();
    expect(reloaded.store.getState().status).toBe('unavailable');
    expect(storage.data.has(SESSION_KEY)).toBe(true);

    fake.setRefreshMode('ok');
    await reloaded.store.bootstrap();
    expect(reloaded.store.getState().status).toBe('authenticated');
  });

  it('whenReady resolves after the first restore, even a failed one', async () => {
    const storage = memoryStorage({ [SESSION_KEY]: 'active' }, 'x');
    fake.setRefreshMode('503');
    const h = createHarness(fake.server.url, { storage });
    void h.store.bootstrap();
    await h.store.whenReady();
    expect(h.store.getState().status).toBe('unavailable');
  });

  it('concurrent bootstrap calls share one restore', async () => {
    const storage = memoryStorage();
    await createHarness(fake.server.url, { storage }).store.signIn(TEST_EMAIL, TEST_PASSWORD);
    const before = fake.refreshCalls();
    const h = createHarness(fake.server.url, { storage });
    await Promise.all([h.store.bootstrap(), h.store.bootstrap(), h.store.bootstrap()]);
    expect(fake.refreshCalls() - before).toBe(1);
  });
});

describe('signIn', () => {
  it('keeps no token in storage and exposes the user', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    expect(h.store.getState()).toMatchObject({ status: 'authenticated', notice: null });
    expect(storage.cookie).toBe(fake.refreshToken());
    // No token is ever within the reach of a script.
    expect([...storage.data]).toEqual([[SESSION_KEY, 'active']]);
  });

  it('wrong credentials: 401 with the backend text, nothing stored', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    const error = await h.store.signIn(TEST_EMAIL, 'nope').then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isApiError(error) && error.message).toBe('Your email or password is incorrect');
    expect(storage.data.size).toBe(0);
    expect(h.store.getState().status).not.toBe('authenticated');
    expect(fake.refreshCalls()).toBe(0);
  });

  it('leaves no session behind when the profile could not be loaded', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    h.api.getMe = () => Promise.reject(new Error('down'));
    await expect(h.store.signIn(TEST_EMAIL, TEST_PASSWORD)).rejects.toThrow('down');
    expect(fake.refreshToken()).toBeNull();
    expect(storage.cookie).toBeNull();
    expect(storage.data.size).toBe(0);
  });
});

describe('acceptInvitation', () => {
  const person = { name: 'Ann', password: TEST_PASSWORD };

  it('looks at the link without an account and sends the secret in the body only', async () => {
    const h = createHarness(fake.server.url);
    const info = await h.api.checkInvitation(TEST_INVITATION);
    expect(info.email).toBe(TEST_EMAIL);
    const sent = fake.server.requests.at(-1);
    expect(sent?.url).toBe('/auth/invitation/check');
    expect(sent?.headers.authorization).toBeUndefined();
  });

  it('signs the new user in', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    await h.store.acceptInvitation({ token: TEST_INVITATION, ...person });
    expect(h.store.getState()).toMatchObject({ status: 'authenticated', notice: null });
    expect(storage.cookie).toBe(fake.refreshToken());
  });

  it('a link that does not work changes nothing', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    await expect(h.store.acceptInvitation({ token: 'used', ...person })).rejects.toMatchObject({
      kind: 'not_found',
    });
    expect(storage.data.size).toBe(0);
  });

  // The link is used up by then: asking to try again would end in "does not work".
  it('sends the person to sign-in when only the profile could not be loaded', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    h.api.getMe = () => Promise.reject(new Error('down'));
    await h.store.acceptInvitation({ token: TEST_INVITATION, ...person });
    expect(h.store.getState()).toEqual({
      status: 'anonymous',
      user: null,
      notice: ACCOUNT_READY_NOTICE,
    });
    expect(storage.data.size).toBe(0);
    expect(fake.refreshToken()).toBeNull();
  });
});

describe('signOut', () => {
  it('ends the server session and clears everything', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    await h.store.signOut();

    expect(h.store.getState()).toEqual({ status: 'anonymous', user: null, notice: null });
    expect(fake.refreshToken()).toBeNull();
    expect(storage.data.size).toBe(0);
    expect(storage.cookie).toBeNull();
    expect(h.tokens.getAccess()).toBeNull();
  });

  it('with an expired access token the cookie ends the server session', async () => {
    const h = createHarness(fake.server.url);
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    fake.expireAccessTokens();
    await h.store.signOut();
    expect(fake.refreshToken()).toBeNull();
    expect(fake.refreshCalls()).toBe(0);
    expect(h.store.getState().status).toBe('anonymous');
  });

  it('without a server it signs out here, and on the server at the next start', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    const logout = h.api.logout.bind(h.api);
    h.api.logout = () =>
      Promise.reject(new ApiError({ kind: 'network', message: 'down', messages: [] }));
    await h.store.signOut();
    expect(h.store.getState().status).toBe('anonymous');
    expect(storage.cookie).not.toBeNull();

    const reloaded = createHarness(fake.server.url, { storage });
    await reloaded.store.bootstrap();
    expect(reloaded.store.getState()).toEqual({ status: 'anonymous', user: null, notice: null });
    expect(fake.refreshToken()).toBeNull();
    expect(storage.cookie).toBeNull();
    expect(storage.data.size).toBe(0);
    expect(logout).toBeDefined();
  });

  it('does not try again when the server has no session to end', async () => {
    const storage = memoryStorage({ [SESSION_KEY]: 'sign-out-pending' });
    const h = createHarness(fake.server.url, { storage });
    await h.store.bootstrap();
    expect(fake.logoutCalls()).toBe(1);
    expect(storage.data.size).toBe(0);
  });

  it('still signs out locally when the server cannot be reached', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    await fake.close();

    await h.store.signOut();

    expect(h.store.getState().status).toBe('anonymous');
    expect(h.tokens.hasSession()).toBe(false);
    fake = await startFakeAuthApi(); // so afterEach has something to close
  });
});

describe('other tabs', () => {
  it('a sign-out in another tab signs this tab out', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);

    storage.data.set(SESSION_KEY, 'sign-out-pending'); // the other tab could not reach the server
    h.store.handleStorageChange();

    expect(h.store.getState()).toMatchObject({ status: 'anonymous', notice: OTHER_TAB_NOTICE });
    expect(h.tokens.getAccess()).toBeNull();
    // Left for the next start.
    expect(h.tokens.isSignOutPending()).toBe(true);
  });

  it('a sign-in in another tab signs an anonymous tab in', async () => {
    const storage = memoryStorage();
    const other = createHarness(fake.server.url, { storage });
    const h = createHarness(fake.server.url, { storage });
    await h.store.bootstrap();
    expect(h.store.getState().status).toBe('anonymous');

    await other.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    h.store.handleStorageChange();
    await h.store.bootstrap();

    expect(h.store.getState().status).toBe('authenticated');
  });

  it('a rotation in another tab does not disturb a signed-in tab', async () => {
    const storage = memoryStorage();
    const h = createHarness(fake.server.url, { storage });
    await h.store.signIn(TEST_EMAIL, TEST_PASSWORD);
    storage.cookie = 'rotated-by-other-tab';
    h.store.handleStorageChange();
    expect(h.store.getState().status).toBe('authenticated');
  });
});
