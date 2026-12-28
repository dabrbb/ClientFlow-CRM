// What this page knows about the session:
//   access token   in memory only: gone on reload, never written anywhere
//   refresh token  not here at all: it is an HttpOnly cookie that only the browser can read
//   a flag         in localStorage: whether there is a session. No secret; it tells a new page
//                  whether to ask for an access token, and other tabs about a sign-in or sign-out
//
// The flag is always read from storage, never cached, so tabs agree. If storage is unavailable
// (blocked, private mode) it stays in memory and the session ends with the page.

export const SESSION_KEY = 'cf.session';
// Up to December 2026 the refresh token itself was stored here.
const OLD_REFRESH_KEY = 'cf.refresh';

const ACTIVE = 'active';
// Signed out here while the server could not be reached: the cookie is still valid.
const SIGN_OUT_PENDING = 'sign-out-pending';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface TokenStore {
  getAccess(): string | null;
  /** Whether the browser should have a refresh cookie. */
  hasSession(): boolean;
  isSignOutPending(): boolean;
  set(accessToken: string): void;
  clear(): void;
  /** Only the copy of this page: the flag belongs to the tab that changed it. */
  forgetAccess(): void;
  /** Like clear, but remembers that the server still has to end the session. */
  clearUntilSignedOut(): void;
}

export function createTokenStore(storage: StorageLike | null): TokenStore {
  let access: string | null = null;
  // Mirror used when storage throws; also what a failed write falls back to.
  let memoryFlag: string | null = null;

  function read(): string | null {
    if (!storage) return memoryFlag;
    try {
      return storage.getItem(SESSION_KEY);
    } catch {
      return memoryFlag;
    }
  }

  function write(accessToken: string | null, flag: string | null): void {
    access = accessToken;
    memoryFlag = flag;
    try {
      if (flag === null) storage?.removeItem(SESSION_KEY);
      else storage?.setItem(SESSION_KEY, flag);
    } catch {
      // The copies in memory serve this page.
    }
  }

  try {
    storage?.removeItem(OLD_REFRESH_KEY);
  } catch {
    // Storage is blocked, so there is nothing in it either.
  }

  return {
    getAccess: () => access,
    hasSession: () => read() === ACTIVE,
    isSignOutPending: () => read() === SIGN_OUT_PENDING,
    set: (accessToken) => write(accessToken, ACTIVE),
    clear: () => write(null, null),
    forgetAccess() {
      access = null;
    },
    clearUntilSignedOut: () => write(null, SIGN_OUT_PENDING),
  };
}

// Reading window.localStorage itself can throw (blocked cookies), hence the try.
export function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
