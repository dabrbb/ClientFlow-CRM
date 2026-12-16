import { describe, expect, it, vi } from 'vitest';
import { createActionRunner } from '@/lib/action-runner';
import { ApiError, isApiError } from '@/lib/api/errors';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createActionRunner', () => {
  it('starts idle', () => {
    const runner = createActionRunner(() => Promise.resolve(1));
    expect(runner.getState()).toEqual({ pending: false, arg: undefined });
  });

  it('is pending with the argument while running, idle after success, and returns the data', async () => {
    const d = deferred<string>();
    const runner = createActionRunner<number, string>(() => d.promise);
    const running = runner.run(7);
    expect(runner.getState()).toEqual({ pending: true, arg: 7 });
    d.resolve('done');
    expect(await running).toEqual({ ok: true, data: 'done' });
    expect(runner.getState()).toEqual({ pending: false, arg: undefined });
  });

  it('turns a failure into an ApiError outcome, never a throw', async () => {
    const original = new ApiError({ kind: 'conflict', status: 409, message: 'taken' });
    const runner = createActionRunner(() => Promise.reject(original));
    const outcome = await runner.run(undefined);
    expect(outcome).toEqual({ ok: false, error: original });
    expect(runner.getState().pending).toBe(false);

    const odd = await createActionRunner(() => Promise.reject(new Error('boom'))).run(undefined);
    expect(odd && !odd.ok && isApiError(odd.error) && odd.error.kind).toBe('unknown');
  });

  it('a second call while pending returns null and does not call the action', async () => {
    const d = deferred<number>();
    const action = vi.fn(() => d.promise);
    const runner = createActionRunner<number, number>(action);
    const first = runner.run(1);
    expect(await runner.run(2)).toBeNull();
    expect(action).toHaveBeenCalledTimes(1);
    expect(runner.getState().arg).toBe(1);
    d.resolve(1);
    await first;
  });

  it('two calls in the same tick send one request', async () => {
    const action = vi.fn(() => Promise.resolve('x'));
    const runner = createActionRunner(action);
    const [a, b] = await Promise.all([runner.run(undefined), runner.run(undefined)]);
    expect(action).toHaveBeenCalledTimes(1);
    expect([a, b].filter((r) => r === null)).toHaveLength(1);
  });

  it('can run again after it finished, also after a failure', async () => {
    const action = vi
      .fn<(n: number) => Promise<number>>()
      .mockRejectedValueOnce(new ApiError({ kind: 'server', status: 500, message: 'x' }))
      .mockResolvedValueOnce(2);
    const runner = createActionRunner(action);
    expect((await runner.run(1))?.ok).toBe(false);
    expect(await runner.run(2)).toEqual({ ok: true, data: 2 });
    expect(action).toHaveBeenCalledTimes(2);
  });

  it('notifies subscribers on start and on finish, and not after unsubscribe', async () => {
    const runner = createActionRunner(() => Promise.resolve(1));
    const listener = vi.fn();
    const off = runner.subscribe(listener);
    await runner.run(undefined);
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    await runner.run(undefined);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('setAction swaps the function a later run uses', async () => {
    const runner = createActionRunner(() => Promise.resolve('old'));
    runner.setAction(() => Promise.resolve('new'));
    expect(await runner.run(undefined)).toEqual({ ok: true, data: 'new' });
  });

  describe('detach (the screen is gone)', () => {
    it('does not start anything', async () => {
      const action = vi.fn(() => Promise.resolve(1));
      const runner = createActionRunner(action);
      runner.detach();
      expect(await runner.run(undefined)).toBeNull();
      expect(action).not.toHaveBeenCalled();
    });

    it('an action finishing after detach reports nothing and notifies nobody, but the runner is free again', async () => {
      const d = deferred<number>();
      const runner = createActionRunner(() => d.promise);
      const listener = vi.fn();
      runner.subscribe(listener);
      const running = runner.run(undefined);
      const calls = listener.mock.calls.length;
      runner.detach();
      d.resolve(1);
      expect(await running).toBeNull();
      expect(listener.mock.calls.length).toBe(calls);
      expect(runner.getState().pending).toBe(false);
    });

    it('a failure after detach is swallowed too', async () => {
      const d = deferred<number>();
      const runner = createActionRunner(() => d.promise);
      const running = runner.run(undefined);
      runner.detach();
      d.reject(new Error('late'));
      expect(await running).toBeNull();
    });

    it('attach again (a strict-mode remount) makes it usable', async () => {
      const runner = createActionRunner(() => Promise.resolve(5));
      runner.detach();
      runner.attach();
      expect(await runner.run(undefined)).toEqual({ ok: true, data: 5 });
    });
  });
});
