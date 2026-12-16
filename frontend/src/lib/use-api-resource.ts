import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError, type ApiError } from '@/lib/api/errors';

// Loads one thing from the API for one part of a screen. Every caller has its own state, so a
// failure here never touches another section's data. No cache, no polling, no retries: `reload`
// (or a new `key`) is the only way to ask again. Replaces TanStack Query until a screen needs more.

export type ResourceStatus = 'loading' | 'success' | 'error';

export interface ApiResource<T> {
  status: ResourceStatus;
  /** The last successful result. During a reload it is the previous one, so the screen does not blank. */
  data: T | null;
  error: ApiError | null;
  reload: () => void;
}

export interface Settled<T> {
  /** `${key}:${attempt}` of the request this result belongs to. */
  id: string;
  data: T | null;
  error: ApiError | null;
}

export const NOTHING_SETTLED: Settled<never> = { id: '', data: null, error: null };

// A result only counts as current while its id matches the request that is asked for now;
// otherwise the new request is still in flight.
export function deriveResource<T>(settled: Settled<T>, id: string): Omit<ApiResource<T>, 'reload'> {
  if (settled.id !== id) return { status: 'loading', data: settled.data, error: null };
  if (settled.error) return { status: 'error', data: null, error: settled.error };
  return { status: 'success', data: settled.data, error: null };
}

export function useApiResource<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  key: string | number = 0,
): ApiResource<T> {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T>>(NOTHING_SETTLED);

  // Callers pass inline functions; the effect must not restart because the function is new.
  const latest = useRef(fetcher);
  useEffect(() => {
    latest.current = fetcher;
  });

  const id = `${key}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    void (async () => latest.current(controller.signal))().then(
      (data) => {
        if (!controller.signal.aborted) setSettled({ id, data, error: null });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setSettled({ id, data: null, error: toApiError(error) });
      },
    );
    // Leaving the page or asking again cancels the request still in flight.
    return () => controller.abort();
  }, [id]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  return { ...deriveResource(settled, id), reload };
}
