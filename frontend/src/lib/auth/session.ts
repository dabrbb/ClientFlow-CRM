import { AxiosError, type AxiosInstance } from 'axios';
import { isApiError } from '@/lib/api/errors';
import type { AuthApi } from '@/lib/auth/auth-api';
import type { TokenStore } from '@/lib/auth/token-store';

declare module 'axios' {
  interface AxiosRequestConfig {
    // Set on the one retry after a refresh, so a second 401 can never start another round.
    _authRetried?: boolean;
  }
}

export type SessionEndReason = 'expired' | 'signed_in_elsewhere' | 'removed' | 'invalid';

// Runs `task` while holding a lock shared by every tab of the browser (see browserLock).
export type LockRunner = <T>(task: () => Promise<T>) => Promise<T>;

export const runWithoutLock: LockRunner = (task) => task();

// navigator.locks serializes the refresh across tabs. The backend rotates the refresh token (the
// old one dies on use), so two tabs refreshing at once with the same token would make the second
// fail with 403 and sign the user out.
export const browserLock: LockRunner = (task) =>
  typeof navigator !== 'undefined' && 'locks' in navigator
    ? navigator.locks.request('cf-auth-refresh', task)
    : task();

export interface Session {
  /** Gets a new token pair; many callers at once share one request. Resolves to the access token. */
  refresh(): Promise<string>;
  isRefreshing(): boolean;
  /** Ends the session: forgets both tokens and tells the app. */
  end(reason: SessionEndReason): void;
}

export interface SessionOptions {
  tokens: TokenStore;
  api: Pick<AuthApi, 'refresh'>;
  onEnded: (reason: SessionEndReason) => void;
  withLock?: LockRunner;
}

export function createSession({
  tokens,
  api,
  onEnded,
  withLock = runWithoutLock,
}: SessionOptions): Session {
  let inflight: Promise<string> | null = null;

  function end(reason: SessionEndReason): void {
    tokens.clear();
    onEnded(reason);
  }

  async function run(): Promise<string> {
    // Read inside the lock: another tab may have rotated the token while this one waited.
    const refreshToken = tokens.getRefresh();
    if (!refreshToken) {
      end('expired');
      throw new Error('There is no refresh token');
    }

    try {
      const pair = await api.refresh(refreshToken);
      tokens.set(pair);
      return pair.accessToken;
    } catch (error) {
      const kind = isApiError(error) ? error.kind : 'unknown';
      // The refresh token is dead (expired, replaced by a newer sign-in, user disabled or removed) or the
      // answer was nonsense: the session is over. Anything else (network, timeout, 5xx, 429)
      // says nothing about the token, so the session stays and the caller can try again later.
      if (kind === 'unauthorized') end('expired');
      else if (kind === 'forbidden') end('signed_in_elsewhere');
      else if (kind === 'not_found') end('removed');
      else if (kind === 'unknown') end('invalid');
      throw error;
    }
  }

  return {
    refresh() {
      inflight ??= withLock(run).finally(() => {
        inflight = null;
      });
      return inflight;
    },
    isRefreshing: () => inflight !== null,
    end,
  };
}

function pathOf(url: string | undefined): string {
  return (url ?? '').replace(/^https?:\/\/[^/]+/, '');
}

// Login and refresh bring their own credentials: no Bearer header is added to them.
function hasOwnCredentials(url: string | undefined): boolean {
  const path = pathOf(url);
  return path === '/auth/login' || path === '/auth/refresh';
}

// No /auth call may trigger a refresh (a refresh that needs a refresh would never end). Logout does
// get the Bearer header, and an expired one is handled by the caller (see signOut).
function isAuthCall(url: string | undefined): boolean {
  return pathOf(url).startsWith('/auth/');
}

// Adds the Bearer header and, on a 401, refreshes once and repeats the request once.
export function attachAuth(client: AxiosInstance, session: Session, tokens: TokenStore): void {
  client.interceptors.request.use(async (config) => {
    if (hasOwnCredentials(config.url)) return config;

    // A refresh is under way: wait for the new token instead of sending one that just died.
    if (session.isRefreshing()) {
      try {
        await session.refresh();
      } catch {
        // The request goes out anyway and fails (or not) on its own terms.
      }
    }

    const token = tokens.getAccess();
    if (token) config.headers.set('Authorization', `Bearer ${token}`);
    return config;
  });

  client.interceptors.response.use(undefined, async (error: unknown) => {
    if (!isApiError(error) || error.kind !== 'unauthorized') throw error;

    const config = error.cause instanceof AxiosError ? error.cause.config : undefined;
    if (!config || config._authRetried || isAuthCall(config.url) || !tokens.getRefresh()) {
      throw error;
    }

    // If the token this request carried is no longer the current one, a refresh already finished
    // while it was in flight: just repeat it. This keeps N failing requests down to one refresh.
    const sent = String(config.headers.get('Authorization') ?? '');
    const current = tokens.getAccess();
    const alreadyRefreshed = current !== null && sent !== `Bearer ${current}`;

    if (!alreadyRefreshed) {
      try {
        await session.refresh();
      } catch (refreshError) {
        // Session over: the caller sees the original 401. Refresh merely failed (network, 5xx):
        // the caller sees why, and the session survives.
        throw tokens.getRefresh() === null ? error : refreshError;
      }
    }

    config._authRetried = true;
    return client.request(config);
  });
}
