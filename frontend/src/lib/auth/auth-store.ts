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
  /** Called when the session flag in storage changed in another tab. */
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

  // Ends the session on the server, which also removes the cookie: the page itself cannot. When that
  // fails, the next start of the app tries again.
  async function endOnServer(): Promise<void> {
    try {
      await api.logout();
      tokens.clear();
    } catch (error) {
      // A 401 means that there is no session to end.
      if (isApiError(error) && error.kind === 'unauthorized') tokens.clear();
      else tokens.clearUntilSignedOut();
    }
  }

  async function restore(): Promise<void> {
    // Before the sign-in page appears, so it cannot remove the cookie of a new session.
    if (tokens.isSignOutPending()) await endOnServer();
    if (!tokens.hasSession()) {
      setState(anonymous(null));
      return;
    }
    setState({ status: 'loading', user: null, notice: null });

    try {
      await session.refresh();
      const user = await api.getMe();
      setState({ status: 'authenticated', user, notice: null });
    } catch (error) {
      if (isApiError(error) && error.kind === 'not_found' && tokens.hasSession()) {
        session.end('removed');
      } else if (!tokens.hasSession()) {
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
      tokens.set(await api.login(email, password));
      try {
        const user = await api.getMe();
        setState({ status: 'authenticated', user, notice: null });
      } catch (error) {
        await endOnServer();
        throw error;
      }
    },

    async acceptInvitation(body) {
      tokens.set(await api.acceptInvitation(body));
      try {
        setState({ status: 'authenticated', user: await api.getMe(), notice: null });
      } catch {
        // The account exists and the link is used up, so this is not a failure to try again.
        await endOnServer();
        setState(anonymous(ACCOUNT_READY_NOTICE));
      }
    },

    async signOut() {
      await endOnServer();
      setState(anonymous(null));
    },

    handleSessionEnded(reason) {
      setState(anonymous(SESSION_NOTICES[reason]));
    },

    handleStorageChange() {
      const hasSession = tokens.hasSession();
      if (!hasSession && state.status !== 'anonymous') {
        tokens.forgetAccess();
        setState(anonymous(OTHER_TAB_NOTICE));
      } else if (hasSession && state.status === 'anonymous') {
        // Another tab signed in: join its session.
        void bootstrap();
      }
    },
  };
}
