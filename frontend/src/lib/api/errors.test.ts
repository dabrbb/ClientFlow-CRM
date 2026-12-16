import { AxiosError, CanceledError } from 'axios';
import { describe, expect, it } from 'vitest';
import type { ErrorResponseDto } from '@/api/schema';
import {
  ApiError,
  getErrorMessage,
  isApiError,
  isErrorBody,
  kindFromStatus,
  toApiError,
} from '@/lib/api/errors';

describe('kindFromStatus', () => {
  it.each([
    [400, 'validation'],
    [422, 'validation'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'conflict'],
    [500, 'server'],
    [502, 'server'],
    [503, 'server'],
    [599, 'server'],
    [405, 'client_error'],
    [413, 'client_error'],
    [429, 'client_error'],
    [499, 'client_error'],
    [302, 'unknown'],
    [200, 'unknown'],
  ])('%i -> %s', (status, kind) => {
    expect(kindFromStatus(status)).toBe(kind);
  });
});

describe('isErrorBody', () => {
  // Typed with the generated schema: if the backend's error shape changes, this stops compiling.
  const sample: ErrorResponseDto = {
    statusCode: 404,
    error: 'Not Found',
    message: 'Client not found',
    path: '/clients/1',
    timestamp: '2026-12-16T10:00:00.000Z',
  };

  it('accepts the documented shape with a string or an array message', () => {
    expect(isErrorBody(sample)).toBe(true);
    expect(isErrorBody({ ...sample, message: ['a', 'b'] })).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'oops'],
    ['an array', []],
    ['missing statusCode', { ...sample, statusCode: undefined }],
    ['numeric message', { ...sample, message: 5 }],
    ['mixed message array', { ...sample, message: ['a', 1] }],
    ['missing path', { ...sample, path: undefined }],
  ])('rejects %s', (_name, value) => {
    expect(isErrorBody(value)).toBe(false);
  });
});

describe('toApiError', () => {
  it('passes an ApiError through unchanged', () => {
    const original = new ApiError({ kind: 'conflict', message: 'x' });
    expect(toApiError(original)).toBe(original);
  });

  it('maps a canceled request', () => {
    const error = toApiError(new CanceledError());
    expect(error.kind).toBe('canceled');
  });

  it('maps timeouts by code', () => {
    expect(toApiError(new AxiosError('t', 'ECONNABORTED')).kind).toBe('timeout');
    expect(toApiError(new AxiosError('t', 'ETIMEDOUT')).kind).toBe('timeout');
  });

  it('maps ERR_NETWORK to network', () => {
    expect(toApiError(new AxiosError('n', 'ERR_NETWORK')).kind).toBe('network');
  });

  it('maps an unrelated Error, a string and null to unknown without throwing', () => {
    for (const value of [new Error('boom'), 'text', null, undefined, 42]) {
      const error = toApiError(value);
      expect(error.kind).toBe('unknown');
      expect(error.message).not.toContain('boom');
    }
  });

  it('trims messages and drops blank ones', () => {
    const axiosError = new AxiosError('bad', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 400,
      statusText: 'Bad Request',
      headers: {},
      config: { headers: {} } as never,
      data: {
        statusCode: 400,
        error: 'Bad Request',
        message: ['  a  ', '', '   '],
        path: '/p',
        timestamp: 't',
      },
    });
    const error = toApiError(axiosError);
    expect(error.messages).toEqual(['a']);
    expect(error.message).toBe('a');
  });
});

describe('ApiError and helpers', () => {
  it('has the right name and is an Error', () => {
    const error = new ApiError({ kind: 'server', message: 'm' });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('ApiError');
    expect(error.messages).toEqual([]);
  });

  it('isApiError narrows only ApiError', () => {
    expect(isApiError(new ApiError({ kind: 'unknown', message: 'm' }))).toBe(true);
    expect(isApiError(new Error('m'))).toBe(false);
  });

  it('getErrorMessage uses the ApiError text and hides other errors', () => {
    expect(getErrorMessage(new ApiError({ kind: 'conflict', message: 'Stage is final' }))).toBe(
      'Stage is final',
    );
    expect(getErrorMessage(new Error('internal stack detail'))).not.toContain('internal');
    expect(getErrorMessage(new Error('x'), 'Could not save')).toBe('Could not save');
  });
});
