import { AxiosError, isCancel } from 'axios';
import type { ErrorBody } from '@/api/types';

// Every failed API call reaches the app as an ApiError, never as a raw AxiosError, so screens
// branch on `kind` instead of poking at axios internals.
//
//   network       no response at all: API down, wrong URL, or a CORS rejection (the browser
//                 reports both the same way)
//   timeout       no response within the client timeout
//   canceled      the caller aborted the request; ignore it
//   validation    400 (and 422, which this backend never sends): `messages` lists what is wrong
//   unauthorized  401: bad credentials on login, a missing or expired token elsewhere
//   forbidden     403: the role or the record rules do not allow it
//   not_found     404: the record does not exist, or the caller may not see it (by design)
//   conflict      409: a business rule blocks it (stage change, leaving with open tasks, ...)
//   client_error  any other 4xx (413, 429, ...)
//   server        5xx, including 502/503/504 from a proxy
//   unknown       anything else (a bug, or a failure that is not an HTTP one)
export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'canceled'
  | 'validation'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'client_error'
  | 'server'
  | 'unknown';

export interface ApiErrorInit {
  kind: ApiErrorKind;
  message: string;
  status?: number;
  messages?: string[];
  path?: string;
  timestamp?: string;
  code?: string;
  cause?: unknown;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** HTTP status; undefined when there was no response. */
  readonly status: number | undefined;
  /** One text per violated rule for validation errors; otherwise the single message, or empty. */
  readonly messages: string[];
  readonly path: string | undefined;
  readonly timestamp: string | undefined;
  /** The axios error code (ERR_NETWORK, ECONNABORTED, ...) when there was one. */
  readonly code: string | undefined;

  // `cause` is the original AxiosError, kept so sign-in can retry a request that failed with 401.
  // It carries the request config, including headers such as Authorization: NEVER log, print or
  // serialize it. (toJSON below leaves it out, and ESLint forbids console in src/lib/api.)
  constructor(init: ApiErrorInit) {
    super(init.message, { cause: init.cause });
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status;
    this.messages = init.messages ?? [];
    this.path = init.path;
    this.timestamp = init.timestamp;
    this.code = init.code;
  }

  // JSON.stringify(error) and serializers must not pick up `cause` or any request data.
  toJSON() {
    return {
      name: this.name,
      kind: this.kind,
      status: this.status,
      message: this.message,
      messages: this.messages,
      path: this.path,
      timestamp: this.timestamp,
      code: this.code,
    };
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

// Texts for the cases where the backend's own text is missing or must not be shown.
const FALLBACK_MESSAGES: Record<ApiErrorKind, string> = {
  network:
    'Cannot reach the server. Check your connection and that the API is running, then try again.',
  timeout: 'The server took too long to respond. Try again.',
  canceled: 'The request was canceled.',
  validation: 'The request was not valid.',
  unauthorized: 'You are not signed in, or your session has expired.',
  forbidden: 'You do not have permission to do this.',
  not_found: 'The requested item was not found.',
  conflict: 'This action conflicts with the current state of the data.',
  client_error: 'The request could not be completed.',
  server: 'Something went wrong on the server. Try again later.',
  unknown: 'Something went wrong.',
};

export function kindFromStatus(status: number): ApiErrorKind {
  if (status === 400 || status === 422) return 'validation';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status >= 500) return 'server';
  if (status >= 400) return 'client_error';
  return 'unknown';
}

// The backend answers every error with this shape; anything else (an HTML page from a proxy, a
// JSON body from another service) is not trusted and gets the fallback text.
export function isErrorBody(value: unknown): value is ErrorBody {
  if (typeof value !== 'object' || value === null) return false;
  const body = value as Record<string, unknown>;
  const messageOk =
    typeof body.message === 'string' ||
    (Array.isArray(body.message) && body.message.every((item) => typeof item === 'string'));
  return (
    typeof body.statusCode === 'number' &&
    typeof body.error === 'string' &&
    typeof body.path === 'string' &&
    typeof body.timestamp === 'string' &&
    messageOk
  );
}

function fromResponse(error: AxiosError, status: number, data: unknown): ApiError {
  const kind = kindFromStatus(status);
  const common = { kind, status, code: error.code, cause: error };

  // Server errors never show the backend text: it is fixed and generic anyway, and a proxy's
  // page must not reach the screen.
  if (kind === 'server' || !isErrorBody(data)) {
    return new ApiError({
      ...common,
      message: FALLBACK_MESSAGES[kind],
      path: isErrorBody(data) ? data.path : undefined,
      timestamp: isErrorBody(data) ? data.timestamp : undefined,
    });
  }

  const messages = (Array.isArray(data.message) ? data.message : [data.message])
    .map((text) => text.trim())
    .filter((text) => text !== '');

  return new ApiError({
    ...common,
    message: messages.length > 0 ? messages.join('; ') : FALLBACK_MESSAGES[kind],
    messages,
    path: data.path,
    timestamp: data.timestamp,
  });
}

// Turns anything thrown by an axios call into an ApiError (an ApiError passes through unchanged).
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (isCancel(error)) {
    return new ApiError({
      kind: 'canceled',
      message: FALLBACK_MESSAGES.canceled,
      code: 'ERR_CANCELED',
      cause: error,
    });
  }

  if (error instanceof AxiosError) {
    if (error.response) {
      return fromResponse(error, error.response.status, error.response.data);
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new ApiError({
        kind: 'timeout',
        message: FALLBACK_MESSAGES.timeout,
        code: error.code,
        cause: error,
      });
    }

    // The request was sent but nothing came back (axios sets `request` only once it is sent).
    if (error.code === 'ERR_NETWORK' || error.request) {
      return new ApiError({
        kind: 'network',
        message: FALLBACK_MESSAGES.network,
        code: error.code,
        cause: error,
      });
    }
  }

  return new ApiError({ kind: 'unknown', message: FALLBACK_MESSAGES.unknown, cause: error });
}

// For screens: the ApiError's own text, or `fallback` for anything else (a thrown Error must not
// be shown to the user as is).
export function getErrorMessage(error: unknown, fallback = FALLBACK_MESSAGES.unknown): string {
  return isApiError(error) ? error.message : fallback;
}
