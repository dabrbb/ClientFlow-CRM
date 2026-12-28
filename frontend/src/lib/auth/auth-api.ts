import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { ApiError } from '@/lib/api/errors';
import type { TokenPair } from '@/lib/auth/token-store';

export type User = components['schemas']['UserResponseDto'];
export type InvitationInfo = components['schemas']['InvitationInfoDto'];
export type AcceptInvitationBody = components['schemas']['AcceptInvitationDto'];

function parseTokens(data: unknown): TokenPair {
  if (typeof data === 'object' && data !== null) {
    const { accessToken, refreshToken } = data as Record<string, unknown>;
    if (
      typeof accessToken === 'string' &&
      accessToken !== '' &&
      typeof refreshToken === 'string' &&
      refreshToken !== ''
    ) {
      return { accessToken, refreshToken };
    }
  }
  throw new ApiError({
    kind: 'unknown',
    message: 'The server sent an unexpected response.',
  });
}

export interface AuthApi {
  login(email: string, password: string): Promise<TokenPair>;
  refresh(refreshToken: string): Promise<TokenPair>;
  /** Whom an invitation link is for; a 404 when the link does not work. */
  checkInvitation(token: string, signal?: AbortSignal): Promise<InvitationInfo>;
  /** Creates the account of the invitation. Not repeatable: the link works once. */
  acceptInvitation(body: AcceptInvitationBody): Promise<TokenPair>;
  getMe(): Promise<User>;
  logout(): Promise<void>;
}

export const LOGOUT_TIMEOUT_MS = 4000;

// `bare` has no authentication interceptors: login, refresh and invitations carry their own credentials, and
// a refresh that went through the refreshing client could trigger itself. `authed` is the app's
// client (Bearer header, refresh on 401) and serves the calls made as the signed-in user.
export function createAuthApi(bare: AxiosInstance, authed: AxiosInstance): AuthApi {
  return {
    async login(email, password) {
      const { data } = await bare.post<unknown>('/auth/login', { email, password });
      return parseTokens(data);
    },

    // The refresh token goes in the Authorization header, not the body: that is what the API reads.
    async refresh(refreshToken) {
      const { data } = await bare.post<unknown>('/auth/refresh', undefined, {
        headers: { Authorization: `Bearer ${refreshToken}` },
      });
      return parseTokens(data);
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
      const { data } = await bare.post<unknown>('/auth/invitation/accept', body);
      return parseTokens(data);
    },

    async getMe() {
      const { data } = await authed.get<User>('/users/me');
      return data;
    },

    // Sign-out must not hang the button when the network is down: short timeout.
    async logout() {
      await authed.post('/auth/logout', undefined, { timeout: LOGOUT_TIMEOUT_MS });
    },
  };
}
