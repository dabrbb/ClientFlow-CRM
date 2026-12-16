import { useEffect, useState, useSyncExternalStore } from 'react';
import { createActionRunner, type ActionOutcome } from '@/lib/action-runner';

export interface ApiAction<A, R> {
  pending: boolean;
  /** The argument of the call in flight, so a list can mark the row that is being changed. */
  arg: A | undefined;
  /** `null` means nothing was sent: another call is running, or the screen is gone. */
  run: (arg: A) => Promise<ActionOutcome<R> | null>;
}

// A write to the API for one part of a screen. See action-runner.ts for the rules.
export function useApiAction<A, R>(action: (arg: A) => Promise<R>): ApiAction<A, R> {
  // Callers pass inline functions; the runner is created once and is handed the newest one.
  const [runner] = useState(() => createActionRunner<A, R>(action));
  useEffect(() => {
    runner.setAction(action);
  });

  useEffect(() => {
    runner.attach();
    return () => runner.detach();
  }, [runner]);

  const state = useSyncExternalStore(runner.subscribe, runner.getState);
  return { pending: state.pending, arg: state.arg, run: runner.run };
}
