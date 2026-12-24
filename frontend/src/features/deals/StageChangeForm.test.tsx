import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { StageChangeForm } from '@/features/deals/StageChangeForm';
import type { DealStage } from '@/lib/api/endpoints/deals';

type Props = Parameters<typeof StageChangeForm>[0];

const base = (over: Partial<Props> = {}): Props => ({
  current: 'NEW',
  selected: null,
  pending: false,
  notice: null,
  noticeKey: 0,
  onSelect: vi.fn(),
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
  onDismissNotice: vi.fn(),
  ...over,
});
const html = (over: Partial<Props> = {}) =>
  renderToStaticMarkup(<StageChangeForm {...base(over)} />);
const radios = (markup: string) =>
  [...markup.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => m[0]);
const values = (markup: string) => radios(markup).map((r) => /value="([A-Z]+)"/.exec(r)?.[1]);
const submit = (markup: string) =>
  markup.match(/<button[^>]*type="submit"[^>]*>(?:(?!<\/button>).)*/s)?.[0] ?? '';
const cancel = (markup: string) =>
  [...markup.matchAll(/<button[^>]*type="button"[^>]*>(?:(?!<\/button>).)*/gs)].map(
    (m) => m[0],
  )[0] ?? '';

describe('StageChangeForm: the choices', () => {
  it.each([
    ['NEW', ['QUALIFICATION', 'NEGOTIATION', 'WON', 'LOST']],
    ['QUALIFICATION', ['NEW', 'NEGOTIATION', 'WON', 'LOST']],
    ['NEGOTIATION', ['NEW', 'QUALIFICATION', 'WON', 'LOST']],
  ] as const)('a deal in %s can move to the four others, as radio buttons', (current, expected) => {
    expect(values(html({ current }))).toEqual(expected);
  });

  it('the current stage is not offered', () => {
    for (const current of ['NEW', 'QUALIFICATION', 'NEGOTIATION'] as DealStage[]) {
      expect(values(html({ current }))).not.toContain(current);
    }
  });

  it.each(['WON', 'LOST'] as const)('a %s deal has no choices and no confirm button', (current) => {
    const markup = html({ current });
    expect(radios(markup)).toEqual([]);
    expect(markup).toContain('final and can no longer be changed');
    expect(submit(markup)).toBe('');
    expect(cancel(markup)).toContain('Cancel');
  });

  it('shows the stage names, in one group with a legend', () => {
    const markup = html();
    expect(markup).toContain('<legend');
    expect(markup).toContain('New stage');
    expect(markup).toContain('Qualification');
    expect(radios(markup).every((r) => r.includes('name="stage"'))).toBe(true);
  });

  it('marks only the chosen stage as checked', () => {
    const checked = radios(html({ selected: 'NEGOTIATION' })).filter((r) =>
      r.includes('checked=""'),
    );
    expect(checked).toHaveLength(1);
    expect(checked[0]).toContain('value="NEGOTIATION"');
    expect(radios(html()).some((r) => r.includes('checked=""'))).toBe(false);
  });
});

describe('StageChangeForm: the confirm button', () => {
  it('is off, and says Change stage, until a stage is chosen', () => {
    const button = submit(html());
    expect(button).toContain('disabled=""');
    expect(button).toContain('Change stage');
  });

  it('says what the chosen move does', () => {
    expect(submit(html({ selected: 'QUALIFICATION', current: 'NEW' }))).toContain(
      'Move to Qualification',
    );
    expect(submit(html({ selected: 'NEGOTIATION' }))).toContain('Move to Negotiation');
    expect(submit(html({ selected: 'WON' }))).toContain('Mark as won');
    expect(submit(html({ selected: 'LOST' }))).toContain('Mark as lost');
  });

  it('is on once a stage is chosen', () => {
    expect(submit(html({ selected: 'QUALIFICATION' }))).not.toContain('disabled=""');
  });

  it('only LOST is styled as destructive', () => {
    expect(submit(html({ selected: 'LOST' }))).toContain('text-destructive');
    expect(submit(html({ selected: 'WON' }))).not.toContain('bg-destructive/10');
    expect(submit(html({ selected: 'NEGOTIATION' }))).not.toContain('bg-destructive/10');
  });
});

describe('StageChangeForm: the warning', () => {
  it('an ordinary move has none', () => {
    expect(html({ selected: 'QUALIFICATION' })).not.toContain('role="note"');
    expect(html()).not.toContain('role="note"');
  });

  it.each([
    ['WON', 'A won deal is final'],
    ['LOST', 'A lost deal is final'],
  ] as const)('moving to %s warns that it is final', (selected, text) => {
    const markup = html({ selected });
    expect(markup).toContain('role="note"');
    expect(markup).toContain(text);
    expect(markup).toContain('cannot be changed again');
  });
});

describe('StageChangeForm: while the request runs', () => {
  it('locks the choices, the confirm button and Cancel, and says so', () => {
    const markup = html({ pending: true, selected: 'WON' });
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toMatch(/<fieldset[^>]*disabled=""/);
    expect(submit(markup)).toContain('disabled=""');
    expect(submit(markup)).toContain('Moving…');
    expect(cancel(markup)).toContain('disabled=""');
  });

  it('is open when idle', () => {
    const markup = html({ selected: 'WON' });
    expect(markup).not.toMatch(/<fieldset[^>]*disabled=""/);
    expect(cancel(markup)).not.toContain('disabled=""');
  });
});

describe('StageChangeForm: what the API said', () => {
  it('shows a refusal as an alert', () => {
    const markup = html({ notice: 'You are not allowed.' });
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('You are not allowed.');
  });

  it('keeps hostile text as text', () => {
    const markup = html({ notice: '<img src=x onerror=alert(1)>' });
    expect(markup).not.toContain('<img');
    expect(markup).toContain('&lt;img');
  });

  it('has no alert when there is nothing to say', () => {
    expect(html()).not.toContain('role="alert"');
  });
});
