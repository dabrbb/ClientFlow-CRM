import { toApiError, type ApiError } from '@/lib/api/errors';

// One action at a time (a POST that changes data), with its state readable from React. Unlike a
// read it is never canceled, never retried and never cached: the server may already have done the
// work, so the only honest thing to do with a late answer is to report it.

export type ActionOutcome<R> = { ok: true; data: R } | { ok: false; error: ApiError };

export interface ActionState<A> {
  pending: boolean;
  /** The argument of the call in flight (e.g. the row being changed); undefined when idle. */
  arg: A | undefined;
}

export interface ActionRunner<A, R> {
  /** Starts the action. Resolves to `null` without calling anything when one is already running or the runner is detached. */
  run: (arg: A) => Promise<ActionOutcome<R> | null>;
  getState: () => ActionState<A>;
  subscribe: (listener: () => void) => () => void;
  /** A detached runner (the screen is gone) writes no state and reports no outcome. Reversible, for strict-mode remounts. */
  /** Swaps the function a later `run` calls (the newest closure of the screen). */
  setAction: (action: (arg: A) => Promise<R>) => void;
  attach: () => void;
  detach: () => void;
}

export function createActionRunner<A, R>(initial: (arg: A) => Promise<R>): ActionRunner<A, R> {
  let action = initial;
  const idle: ActionState<A> = { pending: false, arg: undefined };
  let state = idle;
  let attached = true;
  const listeners = new Set<() => void>();

  const set = (next: ActionState<A>) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  return {
    async run(arg) {
      // Checked and set in the same tick, so two clicks in one event loop turn start one request.
      if (state.pending || !attached) return null;
      set({ pending: true, arg });

      let outcome: ActionOutcome<R>;
      try {
        outcome = { ok: true, data: await action(arg) };
      } catch (error) {
        outcome = { ok: false, error: toApiError(error) };
      }

      if (!attached) {
        state = idle;
        return null;
      }
      set(idle);
      return outcome;
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setAction(next) {
      action = next;
    },
    attach() {
      attached = true;
    },
    detach() {
      attached = false;
    },
  };
}
