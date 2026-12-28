import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { ApiError } from '@/lib/api/errors';

export type User = components['schemas']['UserResponseDto'];
export type InvitationInfo = components['schemas']['InvitationInfoDto'];
export type AcceptInvitationBody = components['schemas']['AcceptInvitationDto'];

function parseAccessToken(data: unknown): string {
  if (typeof data === 'object' && data !== null) {
    const { accessToken } = data as Record<string, unknown>;
    if (typeof accessToken === 'string' && accessToken !== '') return accessToken;
  }
  throw new ApiError({
    kind: 'unknown',
    message: 'The server sent an unexpected response.',
  });
}

// Signing in, refreshing and accepting an invitation resolve to the access token. The refresh token
// arrives as an HttpOnly cookie, which the page never sees.
export interface AuthApi {
  login(email: string, password: string): Promise<string>;
  refresh(): Promise<string>;
  /** Whom an invitation link is for; a 404 when the link does not work. */
  checkInvitation(token: string, signal?: AbortSignal): Promise<InvitationInfo>;
  /** Creates the account of the invitation. Not repeatable: the link works once. */
  acceptInvitation(body: AcceptInvitationBody): Promise<string>;
  getMe(): Promise<User>;
  logout(): Promise<void>;
}

export const LOGOUT_TIMEOUT_MS = 4000;

// Lets the browser store and send the refresh cookie when the API has another address than the page
// (the Vite dev server). On the same address it does so anyway.
const WITH_COOKIE = { withCredentials: true };

// `bare` has no authentication interceptors: login, refresh and invitations carry their own credentials, and
// a refresh that went through the refreshing client could trigger itself. `authed` is the app's
// client (Bearer header, refresh on 401) and serves the calls made as the signed-in user.
export function createAuthApi(bare: AxiosInstance, authed: AxiosInstance): AuthApi {
  return {
    async login(email, password) {
      const { data } = await bare.post<unknown>('/auth/login', { email, password }, WITH_COOKIE);
      return parseAccessToken(data);
    },

    async refresh() {
      const { data } = await bare.post<unknown>('/auth/refresh', undefined, WITH_COOKIE);
      return parseAccessToken(data);
    },

    async checkInvitation(token, signal) {
      const { data } = await bare.post<InvitationInfo>(
        '/auth/invitation/check',
        { token },
        { signal },
      );
      return data;
    },

    async acceptInvitation(body) {
      const { data } = await bare.post<unknown>('/auth/invitation/accept', body, WITH_COOKIE);
      return parseAccessToken(data);
    },

    async getMe() {
      const { data } = await authed.get<User>('/users/me');
      return data;
    },

    // The API takes the access token or, when that has expired, the cookie. Sign-out must not hang the button when the network is down: short timeout.
    async logout() {
      await authed.post('/auth/logout', undefined, {
        ...WITH_COOKIE,
        timeout: LOGOUT_TIMEOUT_MS,
      });
    },
  };
}
