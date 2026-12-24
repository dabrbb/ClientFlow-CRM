import { describe, expect, it } from 'vitest';
import { DEAL_STAGES, canChangeStage } from '@/features/deals/deal-form';
import {
  FINAL_STAGE_NOTE,
  needsConfirmation,
  stageChangeNotice,
  stageChoices,
  stageCopy,
} from '@/features/deals/stage-change';
import type { ActionOutcome } from '@/lib/action-runner';
import { ApiError } from '@/lib/api/errors';
import type { Deal, DealStage } from '@/lib/api/endpoints/deals';
import { deal } from '@/test/fixtures';

const fail = (kind: ApiError['kind'], message = 'API text'): ActionOutcome<never> => ({
  ok: false,
  error: new ApiError({ kind, message }),
});
const ok = (stage: DealStage): ActionOutcome<Deal> => ({ ok: true, data: deal({ stage }) });

describe('stageChoices', () => {
  it.each([
    ['NEW', ['QUALIFICATION', 'NEGOTIATION', 'WON', 'LOST']],
    ['QUALIFICATION', ['NEW', 'NEGOTIATION', 'WON', 'LOST']],
    ['NEGOTIATION', ['NEW', 'QUALIFICATION', 'WON', 'LOST']],
  ] as const)('from %s every other stage, in order', (from, expected) => {
    expect(stageChoices(from)).toEqual(expected);
  });

  it.each(['WON', 'LOST'] as const)('from %s there is nowhere to go', (from) => {
    expect(stageChoices(from)).toEqual([]);
  });

  it('never offers the current stage and agrees with the API rule on all 25 pairs', () => {
    for (const from of DEAL_STAGES) {
      for (const to of DEAL_STAGES) {
        const offered = stageChoices(from).includes(to);
        expect(offered).toBe(from !== to && canChangeStage(from, to));
      }
    }
  });
});

describe('needsConfirmation', () => {
  it('is needed for WON and LOST only', () => {
    const asked = DEAL_STAGES.filter(needsConfirmation);
    expect(asked).toEqual(['WON', 'LOST']);
  });
});

describe('stageCopy', () => {
  it('an ordinary move has no warning and a plain button', () => {
    expect(stageCopy('NEW', 'QUALIFICATION')).toEqual({
      title: 'Change stage',
      description: 'Move this deal from New to Qualification.',
      confirmLabel: 'Move to Qualification',
      pendingLabel: 'Moving…',
      warning: null,
      closes: false,
    });
  });

  it('closing as won says it is final', () => {
    const copy = stageCopy('NEGOTIATION', 'WON');
    expect(copy.closes).toBe(true);
    expect(copy.title).toBe('Mark this deal as won?');
    expect(copy.confirmLabel).toBe('Mark as won');
    expect(copy.warning).toContain('final');
    expect(copy.warning).toContain('cannot be changed again');
  });

  it('closing as lost says it is final', () => {
    const copy = stageCopy('NEW', 'LOST');
    expect(copy.confirmLabel).toBe('Mark as lost');
    expect(copy.warning).toContain('A lost deal is final');
  });

  it('refuses a move the API would refuse, and a move to the same stage', () => {
    expect(() => stageCopy('WON', 'NEW')).toThrow();
    expect(() => stageCopy('LOST', 'WON')).toThrow();
    expect(() => stageCopy('NEW', 'NEW')).toThrow();
  });

  it('the note for a final deal is fixed text', () => {
    expect(FINAL_STAGE_NOTE).toContain('final');
  });
});

describe('stageChangeNotice', () => {
  it('a 200 is a success with nothing to read again', () => {
    expect(stageChangeNotice(ok('WON'), 'WON', null)).toEqual({
      outcome: 'done',
      tone: 'success',
      message: 'Stage changed to Won.',
      refresh: false,
    });
  });

  it.each(['network', 'timeout', 'server'] as const)(
    'an unknown outcome (%s) with no read yet warns and asks for one read',
    (kind) => {
      const notice = stageChangeNotice(fail(kind, 'SECRET'), 'WON', null);
      expect(notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: true });
      expect(notice.message).not.toContain('SECRET');
    },
  );

  it('an unknown outcome is a success when the read shows the target stage', () => {
    expect(stageChangeNotice(fail('server'), 'WON', ok('WON'))).toEqual({
      outcome: 'done',
      tone: 'success',
      message: 'Stage changed to Won.',
      refresh: false,
    });
  });

  it('an unknown outcome with another stage warns, names the stage and asks for no more reads', () => {
    const notice = stageChangeNotice(fail('network'), 'WON', ok('NEGOTIATION'));
    expect(notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: false });
    expect(notice.message).toContain('still in Negotiation');
    expect(notice.message).toContain('Choose the stage again');
  });

  it('an unknown outcome whose read failed says so, and does not claim either result', () => {
    const notice = stageChangeNotice(fail('timeout'), 'LOST', fail('network'));
    expect(notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: false });
    expect(notice.message).toContain('could not be read again');
    expect(notice.message).not.toContain('Stage changed');
  });

  it('an unknown outcome whose read is a 404 says the deal is gone', () => {
    expect(stageChangeNotice(fail('server'), 'WON', fail('not_found'))).toMatchObject({
      outcome: 'missing',
      tone: 'error',
      refresh: false,
    });
  });

  it('a 409 shows the API text and asks for one read', () => {
    const text = 'A WON deal cannot move to NEW: WON and LOST are final stages';
    expect(stageChangeNotice(fail('conflict', text), 'NEW', null)).toEqual({
      outcome: 'conflict',
      tone: 'error',
      message: text,
      refresh: true,
    });
  });

  it('a 409 after the read names the stage the deal is in, and asks for nothing more', () => {
    const notice = stageChangeNotice(fail('conflict', 'Final'), 'NEW', ok('WON'));
    expect(notice).toMatchObject({ outcome: 'conflict', tone: 'error', refresh: false });
    expect(notice.message).toBe('Final. The deal is in Won.');
  });

  it('a 409 text that already ends with a full stop gets no second one', () => {
    for (const text of ['Final.', 'Final. ', 'Final!', 'Final...']) {
      const notice = stageChangeNotice(fail('conflict', text), 'NEW', ok('LOST'));
      expect(notice.message).toBe('Final. The deal is in Lost.');
    }
  });

  it('a 409 whose read failed keeps the API text and does not ask again', () => {
    const notice = stageChangeNotice(fail('conflict', 'Final'), 'NEW', fail('network'));
    expect(notice).toMatchObject({ outcome: 'conflict', message: 'Final', refresh: false });
  });

  it('a 404 is the deal being gone, with no read', () => {
    expect(stageChangeNotice(fail('not_found'), 'WON', null)).toMatchObject({
      outcome: 'missing',
      tone: 'error',
      refresh: false,
    });
  });

  it('a 403 and a 400 are rejections, with no read', () => {
    expect(stageChangeNotice(fail('forbidden', 'No'), 'WON', null)).toMatchObject({
      outcome: 'rejected',
      refresh: false,
    });
    expect(stageChangeNotice(fail('validation', 'Bad'), 'WON', null)).toMatchObject({
      outcome: 'rejected',
      refresh: false,
    });
  });
});
