// Where the two tokens live (a deliberate, temporary choice, see "Security" in the README):
//   access token   in memory only: gone on reload, never written anywhere
//   refresh token  in localStorage, so a reload or a new tab keeps the user signed in
//
// The refresh token is always read from storage, never cached, so tabs agree on the current one
// after another tab rotated or removed it. If storage is unavailable (blocked, private mode) the
// token stays in memory and the session ends with the page.

export const REFRESH_KEY = 'cf.refresh';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface TokenStore {
  getAccess(): string | null;
  getRefresh(): string | null;
  set(tokens: TokenPair): void;
  clear(): void;
}

export function createTokenStore(storage: StorageLike | null): TokenStore {
  let access: string | null = null;
  // Mirror used when storage throws; also what a failed write falls back to.
  let memoryRefresh: string | null = null;

  return {
    getAccess: () => access,

    getRefresh() {
      if (!storage) return memoryRefresh;
      try {
        const value = storage.getItem(REFRESH_KEY);
        return value ? value : null;
      } catch {
        return memoryRefresh;
      }
    },

    set(tokens) {
      access = tokens.accessToken;
      memoryRefresh = tokens.refreshToken;
      try {
        storage?.setItem(REFRESH_KEY, tokens.refreshToken);
      } catch {
        // Keep the session for this page only.
      }
    },

    clear() {
      access = null;
      memoryRefresh = null;
      try {
        storage?.removeItem(REFRESH_KEY);
      } catch {
        // Nothing more can be done; the in-memory copies are already gone.
      }
    },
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
