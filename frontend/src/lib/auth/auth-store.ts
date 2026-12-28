import { isApiError } from '@/lib/api/errors';
import type { AcceptInvitationBody, AuthApi, User } from '@/lib/auth/auth-api';
import type { Session, SessionEndReason } from '@/lib/auth/session';
import type { TokenStore } from '@/lib/auth/token-store';

// loading       restoring the session at startup
// authenticated `user` is set
// anonymous     no session; `notice` says why when the app ended it (null after a manual sign-out)
// unavailable   a session may exist but the server could not be reached: it is kept, and the
//               user can retry instead of being signed out by a network blip
export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'unavailable';

export interface AuthState {
  status: AuthStatus;
  user: User | null;
  notice: string | null;
}

export const SESSION_NOTICES: Record<SessionEndReason, string> = {
  expired: 'Your session has expired. Please sign in again.',
  signed_in_elsewhere:
    'You were signed out: this account signed in somewhere else, or an administrator disabled it. Please sign in again.',
  removed: 'This account no longer exists.',
  invalid: 'The server sent an unexpected response. Please sign in again.',
};

export const ACCOUNT_READY_NOTICE = 'Your account is ready. Sign in with your new password.';
export const OTHER_TAB_NOTICE = 'You were signed out in another tab.';

export interface AuthStore {
  getState(): AuthState;
  subscribe(listener: () => void): () => void;
  /** Resolves once the first session restore has finished (route guards wait for it). */
  whenReady(): Promise<void>;
  bootstrap(): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  /** Creates the account of an invitation and signs in. Rejects only when there is no account. */
  acceptInvitation(body: AcceptInvitationBody): Promise<void>;
  signOut(): Promise<void>;
  handleSessionEnded(reason: SessionEndReason): void;
  /** Called when the refresh token in storage changed in another tab. */
  handleStorageChange(): void;
}

export interface AuthStoreOptions {
  tokens: TokenStore;
  api: AuthApi;
  session: Session;
}

export function createAuthStore({ tokens, api, session }: AuthStoreOptions): AuthStore {
  let state: AuthState = { status: 'loading', user: null, notice: null };
  const listeners = new Set<() => void>();
  let markReady: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    markReady = resolve;
  });
  let booting: Promise<void> | null = null;

  function setState(next: AuthState): void {
    state = next;
    listeners.forEach((listener) => listener());
  }

  const anonymous = (notice: string | null): AuthState => ({
    status: 'anonymous',
    user: null,
    notice,
  });

  async function restore(): Promise<void> {
    if (!tokens.getRefresh()) {
      setState(anonymous(null));
      return;
    }
    setState({ status: 'loading', user: null, notice: null });

    try {
      await session.refresh();
      const user = await api.getMe();
      setState({ status: 'authenticated', user, notice: null });
    } catch (error) {
      if (isApiError(error) && error.kind === 'not_found' && tokens.getRefresh()) {
        session.end('removed');
      } else if (tokens.getRefresh() === null) {
        // The session was ended while restoring; handleSessionEnded already set the state.
        if (state.status === 'loading') setState(anonymous(null));
      } else {
        setState({ status: 'unavailable', user: null, notice: null });
      }
    }
  }

  function bootstrap(): Promise<void> {
    booting ??= restore().finally(() => {
      booting = null;
      markReady();
    });
    return booting;
  }

  return {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    whenReady: () => ready,
    bootstrap,

    async signIn(email, password) {
      const pair = await api.login(email, password);
      tokens.set(pair);
      try {
        const user = await api.getMe();
        setState({ status: 'authenticated', user, notice: null });
      } catch (error) {
        tokens.clear();
        throw error;
      }
    },

    async acceptInvitation(body) {
      tokens.set(await api.acceptInvitation(body));
      try {
        setState({ status: 'authenticated', user: await api.getMe(), notice: null });
      } catch {
        // The account exists and the link is used up, so this is not a failure to try again.
        tokens.clear();
        setState(anonymous(ACCOUNT_READY_NOTICE));
      }
    },

    async signOut() {
      try {
        await api.logout();
      } catch (error) {
        // An expired access token cannot sign out; get a fresh one so the server really ends the
        // refresh session. Any other failure (offline, 5xx) is accepted: the local session is
        // cleared below regardless, and the server one lapses on its own.
        if (isApiError(error) && error.kind === 'unauthorized' && tokens.getRefresh()) {
          try {
            await session.refresh();
            await api.logout();
          } catch {
            // Best effort only.
          }
        }
      } finally {
        tokens.clear();
        setState(anonymous(null));
      }
    },

    handleSessionEnded(reason) {
      setState(anonymous(SESSION_NOTICES[reason]));
    },

    handleStorageChange() {
      const hasToken = tokens.getRefresh() !== null;
      if (!hasToken && state.status !== 'anonymous') {
        tokens.clear();
        setState(anonymous(OTHER_TAB_NOTICE));
      } else if (hasToken && state.status === 'anonymous') {
        // Another tab signed in: join its session.
        void bootstrap();
      }
    },
  };
}
