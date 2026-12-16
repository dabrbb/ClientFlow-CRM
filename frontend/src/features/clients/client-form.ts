import type { ApiError } from '@/lib/api/errors';
import type { CreateClientBody } from '@/lib/api/endpoints/clients';

// The create-client form, without React: what the user typed, what is wrong with it, and what is
// sent. The limits mirror the API (CreateClientDto); the API stays the judge, so a value this file
// lets through can still be refused there and is then shown from its answer (fieldErrorsFromApi).

export type ClientFormField = 'name' | 'email' | 'phone';
export type ClientFormValues = Record<ClientFormField, string>;
export type ClientFormErrors = Partial<Record<ClientFormField, string>>;

export const EMPTY_CLIENT_FORM: ClientFormValues = { name: '', email: '', phone: '' };

export const NAME_LIMITS = { min: 2, max: 100 } as const;
export const PHONE_LIMITS = { min: 5, max: 30 } as const;

// Deliberately loose: something@something.something with no spaces. Real addresses are many and
// odd, so only an obvious typo is caught here and the API decides the rest.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Lengths count UTF-16 units, like the API's validator (an emoji is 2), so both sides agree.
export function validateClientForm(values: ClientFormValues): ClientFormErrors {
  const errors: ClientFormErrors = {};

  const name = values.name.trim();
  if (name.length === 0) errors.name = 'Enter the client name.';
  else if (name.length < NAME_LIMITS.min) {
    errors.name = `The name must be at least ${NAME_LIMITS.min} characters.`;
  } else if (name.length > NAME_LIMITS.max) {
    errors.name = `The name must be at most ${NAME_LIMITS.max} characters.`;
  }

  const email = values.email.trim();
  if (email.length > 0 && !EMAIL_SHAPE.test(email)) {
    errors.email = 'Enter a valid email address, like name@example.com.';
  }

  const phone = values.phone.trim();
  if (phone.length > 0 && phone.length < PHONE_LIMITS.min) {
    errors.phone = `The phone must be at least ${PHONE_LIMITS.min} characters.`;
  } else if (phone.length > PHONE_LIMITS.max) {
    errors.phone = `The phone must be at most ${PHONE_LIMITS.max} characters.`;
  }

  return errors;
}

export function isValidClientForm(values: ClientFormValues): boolean {
  return Object.keys(validateClientForm(values)).length === 0;
}

// The body to send: trimmed, and an optional field left blank is left out altogether (the API
// refuses "" for the email and the phone).
export function toCreateBody(values: ClientFormValues): CreateClientBody {
  const body: CreateClientBody = { name: values.name.trim() };
  const email = values.email.trim();
  const phone = values.phone.trim();
  if (email) body.email = email;
  if (phone) body.phone = phone;
  return body;
}

export interface ApiFormErrors {
  /** One message per field the API named. */
  fields: ClientFormErrors;
  /** Everything else the API said about the request. */
  general: string[];
}

const FIELDS: readonly ClientFormField[] = ['name', 'email', 'phone'];

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// The few messages class-validator gives for these three fields, in the form's own words. Anything
// else keeps the API's text (capitalized), so a new rule on the server still shows up.
function friendlyMessage(field: ClientFormField, line: string): string {
  const noun = field;
  if (line === `${field} must be an email`)
    return 'Enter a valid email address, like name@example.com.';
  if (line === `${field} must be a string`) {
    return field === 'name' ? 'Enter the client name.' : `Enter a valid ${noun}.`;
  }
  if (line === `${field} should not be empty`)
    return field === 'name' ? 'Enter the client name.' : `Enter the ${noun} or leave it blank.`;
  const length =
    /^(name|email|phone) must be (longer|shorter) than or equal to ([0-9]+) characters$/.exec(line);
  if (length) {
    const bound = length[2] === 'longer' ? 'at least' : 'at most';
    return `The ${noun} must be ${bound} ${length[3]} characters.`;
  }
  return capitalize(line);
}

// The API's validation answer is a list like "email must be an email" or "name must be longer than
// or equal to 2 characters": each line that starts with a field name goes to that field (the first
// one wins), the rest is general. Any other kind of error has nothing to say about fields.
export function fieldErrorsFromApi(error: ApiError): ApiFormErrors {
  const result: ApiFormErrors = { fields: {}, general: [] };
  if (error.kind !== 'validation') return result;

  const lines = error.messages.length > 0 ? error.messages : [error.message];
  for (const line of lines) {
    const field = FIELDS.find((name) => line.startsWith(`${name} `));
    if (field) result.fields[field] ??= friendlyMessage(field, line);
    else result.general.push(capitalize(line));
  }
  return result;
}

// A network failure, a timeout and a 5xx do not say whether the client was created: a proxy can
// answer 502/503/504, or the connection can drop, after the server has committed. Everything else
// (400, 401, 403, ...) is an answer from the API and means nothing was created.
export function isUnknownOutcome(error: ApiError): boolean {
  return error.kind === 'network' || error.kind === 'timeout' || error.kind === 'server';
}

// The page of the pool a new client lands on: the pool is oldest first, so the newest client is
// last. `limit` is the page size the URL asks for; `meta.total` is the count before the new one.
export function pageAfterCreate(meta: { total: number }, limit: number): number {
  const size = Math.max(1, Math.floor(limit));
  return Math.max(1, Math.ceil((meta.total + 1) / size));
}
