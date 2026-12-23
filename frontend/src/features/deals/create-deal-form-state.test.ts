import { describe, expect, it } from 'vitest';
import {
  CREATE_STAGES,
  FIELD_IDS,
  FIELD_ORDER,
  firstErrorField,
  shownErrors,
} from '@/features/deals/create-deal-form-state';
import type { CreateDealInput } from '@/features/deals/deal-form';

const input = (over: Partial<CreateDealInput['values']> = {}, clientId: number | null = null) =>
  ({
    values: { title: '', value: '', expectedCloseDate: '', ...over },
    stage: 'NEW',
    clientId,
  }) satisfies CreateDealInput;

describe('CREATE_STAGES', () => {
  it('offers the three open stages only, NEW first', () => {
    expect(CREATE_STAGES).toEqual(['NEW', 'QUALIFICATION', 'NEGOTIATION']);
  });
});

describe('field ids and order', () => {
  it('every field has its own id', () => {
    expect(new Set(Object.values(FIELD_IDS)).size).toBe(FIELD_ORDER.length);
    expect(FIELD_ORDER).toEqual(['title', 'clientId', 'value', 'expectedCloseDate', 'stage']);
  });
});

describe('shownErrors', () => {
  it('shows nothing for a fresh form', () => {
    expect(shownErrors({ input: input(), touched: {}, submitted: false, server: {} })).toEqual({});
  });

  it('shows a wrong field after it was left, not before', () => {
    const state = { input: input({ title: 'a' }), submitted: false, server: {} };
    expect(shownErrors({ ...state, touched: {} })).toEqual({});
    expect(shownErrors({ ...state, touched: { title: true } }).title).toContain('at least 2');
    expect(shownErrors({ ...state, touched: { title: true } }).clientId).toBeUndefined();
  });

  it('shows every wrong field after the first submit', () => {
    const shown = shownErrors({
      input: input({ title: '', value: '1,5' }),
      touched: {},
      submitted: true,
      server: {},
    });
    expect(Object.keys(shown).sort()).toEqual(['clientId', 'title', 'value']);
    expect(shown.clientId).toBe('Choose a client.');
  });

  it('what the API said wins over the local message and shows at once', () => {
    const shown = shownErrors({
      input: input({ title: 'a' }),
      touched: { title: true },
      submitted: true,
      server: { title: 'From the API', clientId: 'Choose a client.' },
    });
    expect(shown.title).toBe('From the API');
    const early = shownErrors({
      input: input({ title: 'Fine' }, 3),
      touched: {},
      submitted: false,
      server: { value: 'Server says no' },
    });
    expect(early).toEqual({ value: 'Server says no' });
  });
});

describe('firstErrorField', () => {
  it('is the first wrong field in the order of the form', () => {
    expect(firstErrorField({ value: 'x', clientId: 'y', stage: 'z' })).toBe('clientId');
    expect(firstErrorField({ stage: 'z', expectedCloseDate: 'd' })).toBe('expectedCloseDate');
    expect(firstErrorField({ title: 't', value: 'x' })).toBe('title');
  });

  it('is null when nothing is wrong', () => {
    expect(firstErrorField({})).toBeNull();
  });
});
