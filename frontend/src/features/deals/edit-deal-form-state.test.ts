import { describe, expect, it } from 'vitest';
import { firstEditErrorField, shownEditErrors } from '@/features/deals/edit-deal-form-state';
import { deal } from '@/test/fixtures';

const current = deal({ title: 'Big deal', value: 100, expectedCloseDate: '2026-12-31' });
const same = { title: 'Big deal', value: '100', expectedCloseDate: '2026-12-31' };
const state = (over: Partial<Parameters<typeof shownEditErrors>[0]> = {}) => ({
  deal: current,
  values: same,
  touched: {},
  submitted: false,
  server: {},
  ...over,
});

describe('shownEditErrors', () => {
  it('shows nothing for an untouched form', () => {
    expect(shownEditErrors(state())).toEqual({});
  });

  it('hides a wrong value until the field is left or a save is tried', () => {
    const values = { ...same, title: 'x' };
    expect(shownEditErrors(state({ values }))).toEqual({});
    expect(shownEditErrors(state({ values, touched: { title: true } })).title).toBeDefined();
    expect(shownEditErrors(state({ values, submitted: true })).title).toBeDefined();
  });

  it('checks only the fields that changed', () => {
    const odd = deal({ title: 'x' });
    expect(
      shownEditErrors(state({ deal: odd, values: { ...same, title: 'x' }, submitted: true })),
    ).toEqual({});
  });

  it('lets the API message win over the local one, at once', () => {
    const values = { ...same, title: 'x' };
    const shown = shownEditErrors(state({ values, server: { title: 'From the API' } }));
    expect(shown.title).toBe('From the API');
  });

  it('has no field for the client or the stage', () => {
    const shown = shownEditErrors(state({ values: { ...same, value: '1.234' }, submitted: true }));
    expect(Object.keys(shown)).toEqual(['value']);
  });
});

describe('firstEditErrorField', () => {
  it('follows the order of the form', () => {
    expect(firstEditErrorField({ expectedCloseDate: 'a', value: 'b' })).toBe('value');
    expect(firstEditErrorField({ title: 'a', value: 'b' })).toBe('title');
    expect(firstEditErrorField({})).toBeNull();
  });
});
