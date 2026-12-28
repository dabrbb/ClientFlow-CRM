import { isUnknownOutcome } from '@/features/clients/client-form';
import type { ApiError } from '@/lib/api/errors';

// The form of an invited person, without React. The limits mirror the API (AcceptInvitationDto).

export interface AcceptValues {
  name: string;
  password: string;
}
export type AcceptField = keyof AcceptValues;
export type AcceptErrors = Partial<Record<AcceptField, string>>;

const between = (length: number, min: number, max: number) => length >= min && length <= max;

export function validateAccept({ name, password }: AcceptValues): AcceptErrors {
  const errors: AcceptErrors = {};
  if (!between(name.trim().length, 2, 50)) errors.name = 'Enter your name, 2 to 50 characters.';
  if (!between(password.length, 6, 32)) {
    errors.password = 'Choose a password of 6 to 32 characters.';
  }
  return errors;
}

export type AcceptProblem =
  /** The link does not work any more: there is nothing left to fill in. */
  | { kind: 'gone'; message: string }
  | { kind: 'fields'; errors: AcceptErrors }
  /** `signIn`: the account exists, or may exist, so a link to the sign-in page helps. */
  | { kind: 'message'; message: string; signIn: boolean };

export function acceptProblem(error: ApiError): AcceptProblem {
  if (error.kind === 'not_found') return { kind: 'gone', message: error.message };
  if (error.kind === 'conflict') {
    return {
      kind: 'message',
      message: 'An account with this email already exists. Sign in instead.',
      signIn: true,
    };
  }
  if (isUnknownOutcome(error)) {
    return {
      kind: 'message',
      message:
        'Could not confirm that your account was created. Try to sign in with this email and password; if that does not work, send the form again.',
      signIn: true,
    };
  }
  if (error.kind === 'validation') {
    const errors: AcceptErrors = {};
    for (const field of ['name', 'password'] as const) {
      const line = error.messages.find((text) => text.startsWith(`${field} `));
      if (line) errors[field] = line.charAt(0).toUpperCase() + line.slice(1);
    }
    if (Object.keys(errors).length > 0) return { kind: 'fields', errors };
  }
  return { kind: 'message', message: error.message, signIn: false };
}
