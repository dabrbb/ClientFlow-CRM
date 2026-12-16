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

export function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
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
  options: { storage?: StorageLike; withLock?: LockRunner } = {},
): Harness {
  const tokens = createTokenStore(options.storage ?? memoryStorage());
  const client = createApiClient({ baseURL, timeoutMs: 3000 });
  const api = createAuthApi(createApiClient({ baseURL, timeoutMs: 3000 }), client);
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
