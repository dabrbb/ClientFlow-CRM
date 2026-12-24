import { describe, expect, it, vi } from 'vitest';
import { performStageChange } from '@/features/deals/stage-change-run';
import type { ActionOutcome } from '@/lib/action-runner';
import { ApiError } from '@/lib/api/errors';
import type { Deal, DealStage } from '@/lib/api/endpoints/deals';
import { deal } from '@/test/fixtures';

const fail = (kind: ApiError['kind'], message = 'API text'): ActionOutcome<never> => ({
  ok: false,
  error: new ApiError({ kind, message }),
});
const ok = (stage: DealStage): ActionOutcome<Deal> => ({ ok: true, data: deal({ stage }) });

// Runs one stage change against canned answers and reports how often each request was made.
async function run(
  to: DealStage,
  patchAnswer: ActionOutcome<Deal> | null,
  readAnswer: ActionOutcome<Deal> | null = ok('NEW'),
) {
  const patch = vi.fn(() => Promise.resolve(patchAnswer));
  const read = vi.fn(() => Promise.resolve(readAnswer));
  const result = await performStageChange({ to, patch, read });
  return { result, patch, read };
}

describe('performStageChange: a 200', () => {
  it('uses the PATCH answer as the new deal, closes the dialog and reads nothing', async () => {
    const answer = ok('QUALIFICATION');
    const { result, patch, read } = await run('QUALIFICATION', answer);
    expect(patch).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
    expect(result).toEqual({
      notice: {
        outcome: 'done',
        tone: 'success',
        message: 'Stage changed to Qualification.',
        refresh: false,
      },
      baseline: answer.ok ? answer.data : null,
      close: true,
      dialogMessage: null,
    });
  });

  it('sends only the stage', async () => {
    const { patch } = await run('LOST', ok('LOST'));
    expect(patch).toHaveBeenCalledWith({ stage: 'LOST' });
  });
});

describe('performStageChange: refusals that leave the dialog open', () => {
  it.each([
    ['400', 'validation', 'The server did not accept the data'],
    ['403', 'forbidden', 'You are not allowed'],
    ['another 4xx', 'client_error', 'Too many requests'],
  ] as const)(
    'a %s keeps the dialog open with its text and reads nothing',
    async (_n, kind, text) => {
      const { result, patch, read } = await run('WON', fail(kind, text));
      expect(patch).toHaveBeenCalledTimes(1);
      expect(read).not.toHaveBeenCalled();
      expect(result?.close).toBe(false);
      expect(result?.notice).toBeNull();
      expect(result?.baseline).toBeNull();
      expect(result?.dialogMessage).toContain(text);
    },
  );
});

describe('performStageChange: a 404', () => {
  it('closes the dialog, says the deal is gone and reads nothing', async () => {
    const { result, patch, read } = await run('WON', fail('not_found'));
    expect(patch).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
    expect(result).toMatchObject({ close: true, baseline: null, dialogMessage: null });
    expect(result?.notice).toMatchObject({ outcome: 'missing', tone: 'error' });
    expect(result?.notice?.message).toContain('no longer available');
  });
});

describe('performStageChange: a 409', () => {
  it('reads the deal once, shows it and names its stage', async () => {
    const read = ok('WON');
    const { result, patch, read: reads } = await run('NEW', fail('conflict', 'Final'), read);
    expect(patch).toHaveBeenCalledTimes(1);
    expect(reads).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ close: true, dialogMessage: null });
    expect(result?.baseline).toEqual(read.ok ? read.data : null);
    expect(result?.notice).toMatchObject({ outcome: 'conflict', tone: 'error' });
    expect(result?.notice?.message).toBe('Final. The deal is in Won.');
  });

  it('keeps the API text and no baseline when the read fails, and does not read again', async () => {
    const { result, patch, read } = await run('NEW', fail('conflict', 'Final'), fail('network'));
    expect(patch).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ close: true, baseline: null });
    expect(result?.notice).toMatchObject({ outcome: 'conflict', message: 'Final', refresh: false });
  });
});

describe('performStageChange: an unknown outcome', () => {
  it.each(['network', 'timeout', 'server'] as const)(
    '%s: one PATCH, one read, never a second PATCH',
    async (kind) => {
      const { patch, read } = await run('WON', fail(kind, 'SECRET'), ok('WON'));
      expect(patch).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
    },
  );

  it('the read shows the target stage: success, and that deal is the baseline', async () => {
    const read = ok('WON');
    const { result } = await run('WON', fail('server', 'SECRET'), read);
    expect(result).toMatchObject({ close: true, dialogMessage: null });
    expect(result?.baseline).toEqual(read.ok ? read.data : null);
    expect(result?.notice).toMatchObject({
      outcome: 'done',
      tone: 'success',
      message: 'Stage changed to Won.',
    });
  });

  it('the read shows another stage: a warning with that stage, and that deal is the baseline', async () => {
    const read = ok('NEGOTIATION');
    const { result } = await run('WON', fail('network', 'SECRET'), read);
    expect(result?.baseline).toEqual(read.ok ? read.data : null);
    expect(result?.close).toBe(true);
    expect(result?.notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: false });
    expect(result?.notice?.message).toContain('still in Negotiation');
    expect(result?.notice?.message).not.toContain('SECRET');
  });

  it('the read fails: a warning, no baseline, and the read is not repeated', async () => {
    const { result, patch, read } = await run('LOST', fail('timeout'), fail('server'));
    expect(patch).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ close: true, baseline: null, dialogMessage: null });
    expect(result?.notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: false });
    expect(result?.notice?.message).toContain('could not be read again');
  });

  it('the read is a 404: the deal is gone', async () => {
    const { result } = await run('WON', fail('server'), fail('not_found'));
    expect(result).toMatchObject({ close: true, baseline: null });
    expect(result?.notice).toMatchObject({ outcome: 'missing', tone: 'error' });
  });

  it('the read could not start: a warning that does not ask for another read', async () => {
    const { result, read } = await run('WON', fail('network'), null);
    expect(read).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ close: true, baseline: null });
    expect(result?.notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: false });
  });
});

describe('performStageChange: nothing was sent', () => {
  it('another request was running: no result, no read', async () => {
    const { result, patch, read } = await run('WON', null);
    expect(patch).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
    expect(result).toBeNull();
  });
});

describe('performStageChange: the result is unambiguous', () => {
  it('has a page notice exactly when the dialog closes, and a dialog message exactly when it stays', async () => {
    const cases: Array<[ActionOutcome<Deal>, ActionOutcome<Deal>]> = [
      [ok('WON'), ok('NEW')],
      [fail('validation'), ok('NEW')],
      [fail('forbidden'), ok('NEW')],
      [fail('not_found'), ok('NEW')],
      [fail('conflict', 'Final'), ok('WON')],
      [fail('network'), ok('WON')],
      [fail('server'), fail('network')],
    ];
    for (const [patchAnswer, readAnswer] of cases) {
      const { result } = await run('WON', patchAnswer, readAnswer);
      expect(result).not.toBeNull();
      expect(result!.close).toBe(result!.notice !== null);
      expect(result!.close).toBe(result!.dialogMessage === null);
    }
  });
});
