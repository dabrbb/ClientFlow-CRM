import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import { NOTHING_SETTLED, deriveResource, type Settled } from '@/lib/use-api-resource';

const failure = new ApiError({ kind: 'server', message: 'down' });

describe('deriveResource', () => {
  it('is loading before anything has settled', () => {
    expect(deriveResource(NOTHING_SETTLED, '0:0')).toEqual({
      status: 'loading',
      data: null,
      error: null,
    });
  });

  it('is success when the settled result belongs to the current request', () => {
    const settled: Settled<number> = { id: '0:0', data: 5, error: null };
    expect(deriveResource(settled, '0:0')).toEqual({ status: 'success', data: 5, error: null });
  });

  it('is error, with no data, when the current request failed', () => {
    const settled: Settled<number> = { id: '0:0', data: null, error: failure };
    expect(deriveResource(settled, '0:0')).toEqual({ status: 'error', data: null, error: failure });
  });

  it('after a reload (new id) it is loading again but keeps the previous data', () => {
    const settled: Settled<number> = { id: '0:0', data: 5, error: null };
    expect(deriveResource(settled, '0:1')).toEqual({ status: 'loading', data: 5, error: null });
    expect(deriveResource(settled, '1:0')).toEqual({ status: 'loading', data: 5, error: null });
  });

  it('after a failed request, a reload starts from loading with no data', () => {
    const settled: Settled<number> = { id: '0:0', data: null, error: failure };
    expect(deriveResource(settled, '0:1')).toEqual({ status: 'loading', data: null, error: null });
  });

  it('an old result never counts as the current one (a late answer to a past request)', () => {
    const late: Settled<string> = { id: '0:0', data: 'old', error: null };
    expect(deriveResource(late, '0:2').status).toBe('loading');
  });
});
