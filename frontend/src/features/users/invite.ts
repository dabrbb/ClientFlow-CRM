import { isUnknownOutcome } from '@/features/clients/client-form';
import type { ActionOutcome } from '@/lib/action-runner';
import type { ApiError } from '@/lib/api/errors';

// The logic of invitations on the Users page, without React.

export const NOT_AN_EMAIL = 'Enter a valid email address, like name@example.com.';

// Loose on purpose, like the client form: the API decides the rest.
export function emailProblem(email: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? null : NOT_AN_EMAIL;
}

// After the "#", so the browser never sends the secret with the address and it stays out of logs.
export const inviteLink = (origin: string, token: string): string => `${origin}/invite#${token}`;

// The link repeats the address the admin has open, which may mean "this computer" only.
export const opensOnlyHere = (hostname: string): boolean =>
  ['localhost', '127.0.0.1', '[::1]'].includes(hostname);

export const isExpired = (invitation: { expiresAt: string }, now: number): boolean =>
  Date.parse(invitation.expiresAt) <= now;

export interface InviteProblem {
  /** Said about the email itself, so it is shown under the field. */
  email: string | null;
  message: string | null;
}

export function inviteProblem(error: ApiError): InviteProblem {
  if (error.kind === 'conflict') {
    return { email: 'A user with this email already exists.', message: null };
  }
  if (error.kind === 'validation' && error.messages.some((line) => line.startsWith('email '))) {
    return { email: NOT_AN_EMAIL, message: null };
  }
  if (isUnknownOutcome(error)) {
    return {
      email: null,
      message:
        'Could not confirm that the invitation was created. It is safe to try again: only the newest link will work.',
    };
  }
  return { email: null, message: error.message };
}

export interface RevokeNotice {
  tone: 'success' | 'warning' | 'error';
  message: string;
  /** Load the lists again: they have changed, or it is not known. */
  refresh: boolean;
}

export function revokeNotice(outcome: ActionOutcome<unknown>, email: string): RevokeNotice {
  if (outcome.ok) {
    return {
      tone: 'success',
      message: `The invitation of ${email} was revoked. Its link no longer works.`,
      refresh: true,
    };
  }
  const { error } = outcome;
  if (isUnknownOutcome(error)) {
    return {
      tone: 'warning',
      message: `Could not confirm that the invitation of ${email} was revoked. The list was refreshed; if it is still there, revoke it again.`,
      refresh: true,
    };
  }
  if (error.kind === 'not_found') {
    return {
      tone: 'warning',
      message: `The invitation of ${email} was already used or revoked. The lists were refreshed.`,
      refresh: true,
    };
  }
  return { tone: 'error', message: error.message, refresh: false };
}
