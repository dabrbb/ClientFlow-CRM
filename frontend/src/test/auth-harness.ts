import type { AxiosInstance } from 'axios';
import { createApiClient } from '@/lib/api/client';
import { createAuthApi, type AuthApi } from '@/lib/auth/auth-api';
import { createAuthStore, type AuthStore } from '@/lib/auth/auth-store';
import {
  attachAuth,
  createSession,
  runWithoutLock,
  type LockRunner,
  type Session,
  type SessionEndReason,
} from '@/lib/auth/session';
import { createTokenStore, type StorageLike, type TokenStore } from '@/lib/auth/token-store';

/** One browser profile: its storage and its refresh cookie, shared by the tabs. */
export interface MemoryStorage extends StorageLike {
  data: Map<string, string>;
  cookie: string | null;
}

export function memoryStorage(
  initial: Record<string, string> = {},
  cookie: string | null = null,
): MemoryStorage {
  const data = new Map(Object.entries(initial));
  return {
    data,
    cookie,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

// Node has no cookies, so this does what a browser does: only for calls made withCredentials.
function keepCookies(client: AxiosInstance, browser: MemoryStorage): void {
  client.interceptors.request.use((config) => {
    if (config.withCredentials && browser.cookie) {
      config.headers.set('Cookie', `cf_refresh=${browser.cookie}`);
    }
    return config;
  });
  client.interceptors.response.use((response) => {
    const [header] = response.headers['set-cookie'] ?? [];
    if (header && response.config.withCredentials) {
      browser.cookie = /^cf_refresh=([^;]*)/.exec(header)?.[1] || null;
    }
    return response;
  });
}

// A lock like navigator.locks: callers run one at a time, in arrival order.
export function createMutexLock(): LockRunner {
  let tail: Promise<unknown> = Promise.resolve();
  return (task) => {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
}

export interface Harness {
  tokens: TokenStore;
  api: AuthApi;
  session: Session;
  client: AxiosInstance;
  store: AuthStore;
  ended: SessionEndReason[];
}

// One "tab": its own in-memory access token, sharing `storage` (and optionally `withLock`) with
// other harnesses to model several tabs of one browser.
export function createHarness(
  baseURL: string,
  options: { storage?: MemoryStorage; withLock?: LockRunner } = {},
): Harness {
  const browser = options.storage ?? memoryStorage();
  const tokens = createTokenStore(browser);
  const client = createApiClient({ baseURL, timeoutMs: 3000 });
  const bare = createApiClient({ baseURL, timeoutMs: 3000 });
  keepCookies(client, browser);
  keepCookies(bare, browser);
  const api = createAuthApi(bare, client);
  const ended: SessionEndReason[] = [];
  const session = createSession({
    tokens,
    api,
    withLock: options.withLock ?? runWithoutLock,
    onEnded: (reason) => {
      ended.push(reason);
      store.handleSessionEnded(reason);
    },
  });
  attachAuth(client, session, tokens);
  const store = createAuthStore({ tokens, api, session });
  return { tokens, api, session, client, store, ended };
}
