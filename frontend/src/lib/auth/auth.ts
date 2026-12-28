import { apiClient, createApiClient } from '@/lib/api/client';
import { createAuthApi } from '@/lib/auth/auth-api';
import { createAuthStore } from '@/lib/auth/auth-store';
import { attachAuth, browserLock, createSession } from '@/lib/auth/session';
import { SESSION_KEY, createTokenStore, getBrowserStorage } from '@/lib/auth/token-store';
import { env } from '@/lib/env';

// Composition root: wires the pieces into the one session the app uses.
const storage = getBrowserStorage();
export const tokens = createTokenStore(storage);

export const authApi = createAuthApi(createApiClient({ baseURL: env.API_URL }), apiClient);

const session = createSession({
  tokens,
  api: authApi,
  withLock: browserLock,
  onEnded: (reason) => authStore.handleSessionEnded(reason),
});

attachAuth(apiClient, session, tokens);

export const authStore = createAuthStore({ tokens, api: authApi, session });

// Restores the session and follows sign-in/sign-out made in other tabs. Call once at startup.
export function startAuth(): void {
  window.addEventListener('storage', (event) => {
    // key === null means the whole storage was cleared.
    if (event.storageArea === storage && (event.key === SESSION_KEY || event.key === null)) {
      authStore.handleStorageChange();
    }
  });
  void authStore.bootstrap();
}
