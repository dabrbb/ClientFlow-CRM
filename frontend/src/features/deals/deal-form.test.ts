import { describe, expect, it } from 'vitest';
import {
  canChangeStage,
  changedFields,
  fieldErrorsFromApi,
  hasChanges,
  isFinalStage,
  isRealDate,
  isUnknownOutcome,
  parseValue,
  toCreateBody,
  toStageBody,
  toUpdateBody,
  validateCreateDeal,
  validateDealForm,
  validateEditForm,
  valuesFromDeal,
  type CreateDealInput,
  type DealFormValues,
} from '@/features/deals/deal-form';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const form = (over: Partial<DealFormValues> = {}): DealFormValues => ({
  title: 'Big deal',
  value: '',
  expectedCloseDate: '',
  ...over,
});

const input = (over: Partial<CreateDealInput> = {}): CreateDealInput => ({
  values: form(),
  stage: 'NEW',
  clientId: 4,
  ...over,
});

describe('parseValue', () => {
  it('reads plain positive amounts with up to two decimals', () => {
    expect(parseValue('3500')).toBe(3500);
    expect(parseValue('3500.5')).toBe(3500.5);
    expect(parseValue('0.99')).toBe(0.99);
    expect(parseValue(' 12.34 ')).toBe(12.34);
    expect(parseValue('007')).toBe(7);
    expect(parseValue('3500.50')).toBe(3500.5);
    expect(parseValue('0.01')).toBe(0.01);
  });

  it('blank means no amount (null)', () => {
    expect(parseValue('')).toBeNull();
    expect(parseValue('   ')).toBeNull();
  });

  it.each([
    '0',
    '0.00',
    '-5',
    '+5',
    '1.234',
    '1,5',
    '1 000',
    '1e3',
    '.5',
    '5.',
    'abc',
    '1.2.3',
    '１２',
    '10000000000000',
    '10000000000000.00',
    '999999999999999.99',
    'NaN',
    'Infinity',
  ])('refuses %j', (text) => {
    expect(parseValue(text)).toBeUndefined();
  });
});

describe('parseValue: money precision', () => {
  const cents = (text: string) => Math.round((parseValue(text) as number) * 100);

  it('the largest amount is 9,999,999,999,999.99 and its cents are a safe integer', () => {
    expect(parseValue('9999999999999.99')).toBe(9_999_999_999_999.99);
    expect(cents('9999999999999.99')).toBe(999_999_999_999_999);
    expect(Number.isSafeInteger(cents('9999999999999.99'))).toBe(true);
    expect(cents('9999999999999.99')).toBeLessThanOrEqual(Number.MAX_SAFE_INTEGER);
  });

  it('the next whole amount past the limit is refused, with and without decimals', () => {
    for (const text of ['10000000000000', '10000000000000.0', '10000000000000.01']) {
      expect(parseValue(text)).toBeUndefined();
    }
  });

  it('one and two decimals at the limit are kept as typed', () => {
    expect(parseValue('9999999999999.9')).toBe(9_999_999_999_999.9);
    expect(parseValue('9999999999999.90')).toBe(9_999_999_999_999.9);
    expect(parseValue('9999999999999.1')).toBe(9_999_999_999_999.1);
    expect(parseValue('9999999999999.01')).toBe(9_999_999_999_999.01);
    expect(parseValue('9999999999999')).toBe(9_999_999_999_999);
  });

  it('leading zeros do not count as digits of the amount', () => {
    expect(parseValue('0000000000000012.5')).toBe(12.5);
  });

  it('what is read is exactly what was typed: back to two decimals gives the same text', () => {
    const samples = [
      '3500.50',
      '0.01',
      '0.10',
      '0.29',
      '1.15',
      '19.99',
      '123456789.12',
      '999999999999.99',
      '4503599627370.49',
      '8999999999999.99',
      '9999999999999.99',
      '9999999999999.01',
      '5000000000000.05',
    ];
    for (const text of samples) {
      const value = parseValue(text) as number;
      expect(value.toFixed(2)).toBe(text);
      expect(cents(text)).toBe(Number(text.replace('.', '')));
    }
  });

  it('a few thousand amounts at the top of the range all keep their cents', () => {
    for (let i = 0; i < 3000; i++) {
      const whole = 9_999_999_999_999 - ((i * 7919) % 100_000);
      const frac = String((i * 37) % 100).padStart(2, '0');
      const text = `${whole}.${frac}`;
      const value = parseValue(text) as number;
      expect(value.toFixed(2)).toBe(text);
      expect(cents(text)).toBe(whole * 100 + Number(frac));
    }
  });
});

describe('isRealDate', () => {
  it('accepts real calendar days, leap days and the past', () => {
    for (const d of ['2026-12-31', '2024-02-29', '2000-02-29', '0001-01-01', '1999-01-01']) {
      expect(isRealDate(d)).toBe(true);
    }
  });

  it.each([
    '2026-02-30',
    '2025-02-29',
    '1900-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-01-00',
    '2026-04-31',
    '0000-01-01',
    '2026-1-1',
    '26-01-01',
    '2026/01/01',
    '2026-01-01T00:00:00Z',
    ' 2026-01-01',
    '',
    'tomorrow',
  ])('refuses %j', (d) => {
    expect(isRealDate(d)).toBe(false);
  });
});

describe('validateDealForm', () => {
  it('passes a minimal and a full form', () => {
    expect(validateDealForm(form())).toEqual({});
    expect(validateDealForm(form({ value: '10.5', expectedCloseDate: '2027-01-31' }))).toEqual({});
  });

  it('checks the title length after trimming, in UTF-16 units', () => {
    const title = (text: string) => validateDealForm(form({ title: text })).title;
    expect(title('')).toBe('Enter the deal title.');
    expect(title('   ')).toBe('Enter the deal title.');
    expect(title(' a ')).toContain('at least 2');
    expect(title('ab')).toBeUndefined();
    expect(title('x'.repeat(100))).toBeUndefined();
    expect(title('x'.repeat(101))).toContain('at most 100');
    expect(title('😀'.repeat(50))).toBeUndefined();
    expect(title('😀'.repeat(51))).toContain('at most 100');
  });

  it('explains each way an amount can be wrong', () => {
    const msg = (value: string) => validateDealForm(form({ value })).value;
    expect(msg('0')).toBe('The amount must be greater than zero.');
    expect(msg('0.00')).toBe('The amount must be greater than zero.');
    expect(msg('1.234')).toBe('Use at most 2 decimal places.');
    expect(msg('1,5')).toContain('dot');
    expect(msg('-5')).toContain('positive number');
    expect(msg('abc')).toContain('positive number');
    expect(msg('10000000000000')).toBe('The amount is too large.');
    expect(msg('10000000000000.5')).toBe('The amount is too large.');
    expect(msg('')).toBeUndefined();
    expect(msg('5')).toBeUndefined();
  });

  it('checks the date only when one is typed', () => {
    const msg = (expectedCloseDate: string) =>
      validateDealForm(form({ expectedCloseDate })).expectedCloseDate;
    expect(msg('')).toBeUndefined();
    expect(msg('2026-02-30')).toBe('Enter a real date as YYYY-MM-DD.');
    expect(msg('2026-12-31')).toBeUndefined();
  });

  it('reports every wrong field at once', () => {
    expect(
      Object.keys(validateDealForm({ title: '', value: 'x', expectedCloseDate: 'y' })).sort(),
    ).toEqual(['expectedCloseDate', 'title', 'value']);
  });
});

describe('validateCreateDeal', () => {
  it('passes a complete input', () => {
    expect(validateCreateDeal(input())).toEqual({});
  });

  it('needs a client: none, zero, negative, fractional or too large are refused', () => {
    for (const clientId of [null, 0, -3, 1.5, Number.NaN, 2_147_483_648]) {
      expect(validateCreateDeal(input({ clientId })).clientId).toBe('Choose a client.');
    }
    expect(validateCreateDeal(input({ clientId: 2_147_483_647 })).clientId).toBeUndefined();
  });

  it('needs a known stage', () => {
    expect(validateCreateDeal(input({ stage: 'ARCHIVED' as never })).stage).toBe('Choose a stage.');
    for (const stage of ['NEW', 'QUALIFICATION', 'NEGOTIATION', 'WON', 'LOST'] as const) {
      expect(validateCreateDeal(input({ stage })).stage).toBeUndefined();
    }
  });

  it('includes the field errors', () => {
    expect(validateCreateDeal(input({ values: form({ title: 'a' }) })).title).toBeDefined();
  });
});

describe('toCreateBody', () => {
  it('sends only what was filled: no blank amount or date', () => {
    expect(toCreateBody(input({ values: form({ title: '  Big deal ' }) }))).toEqual({
      title: 'Big deal',
      stage: 'NEW',
      clientId: 4,
    });
  });

  it('has no amount or date key at all when they are blank (not even undefined)', () => {
    const body = toCreateBody(input({ values: form({ value: '  ', expectedCloseDate: '  ' }) }));
    expect(Object.keys(body).sort()).toEqual(['clientId', 'stage', 'title']);
  });

  it('sends a typed amount as a number and a date as typed', () => {
    expect(
      toCreateBody(
        input({
          values: form({ value: ' 3500.50 ', expectedCloseDate: ' 2027-05-06 ' }),
          stage: 'QUALIFICATION',
          clientId: 9,
        }),
      ),
    ).toEqual({
      title: 'Big deal',
      stage: 'QUALIFICATION',
      clientId: 9,
      value: 3500.5,
      expectedCloseDate: '2027-05-06',
    });
  });

  it('refuses invalid input instead of dropping a bad field', () => {
    expect(() => toCreateBody(input({ values: form({ value: 'abc' }) }))).toThrow();
    expect(() => toCreateBody(input({ clientId: null }))).toThrow();
  });
});

const stored: { title: string; value: number | null; expectedCloseDate: string | null } = {
  title: 'Big deal',
  value: 3500,
  expectedCloseDate: '2027-01-31',
};

describe('valuesFromDeal', () => {
  it('turns null into an empty input, never the word null', () => {
    expect(valuesFromDeal({ title: 'x', value: null, expectedCloseDate: null })).toEqual({
      title: 'x',
      value: '',
      expectedCloseDate: '',
    });
    expect(valuesFromDeal(stored)).toEqual({
      title: 'Big deal',
      value: '3500',
      expectedCloseDate: '2027-01-31',
    });
  });
});

describe('changedFields and hasChanges', () => {
  const start = valuesFromDeal(stored);

  it('an untouched form has no changes', () => {
    expect(changedFields(stored, start)).toEqual([]);
    expect(hasChanges(stored, start)).toBe(false);
  });

  it('spaces around the text, or 3500.00 for 3500, is not a change', () => {
    expect(hasChanges(stored, { ...start, title: '  Big deal  ' })).toBe(false);
    expect(hasChanges(stored, { ...start, value: '3500.00' })).toBe(false);
    expect(hasChanges(stored, { ...start, value: ' 3500 ' })).toBe(false);
    expect(hasChanges(stored, { ...start, expectedCloseDate: ' 2027-01-31 ' })).toBe(false);
  });

  it('lists each changed field in form order', () => {
    expect(
      changedFields(stored, { title: 'New', value: '1', expectedCloseDate: '2028-01-01' }),
    ).toEqual(['title', 'value', 'expectedCloseDate']);
    expect(changedFields(stored, { ...start, value: '4000' })).toEqual(['value']);
  });

  it('clearing the amount or the date is a change; clearing an already empty one is not', () => {
    expect(changedFields(stored, { ...start, value: '' })).toEqual(['value']);
    expect(changedFields(stored, { ...start, expectedCloseDate: '' })).toEqual([
      'expectedCloseDate',
    ]);
    const empty = { title: 'Big deal', value: null, expectedCloseDate: null };
    expect(hasChanges(empty, valuesFromDeal(empty))).toBe(false);
    expect(hasChanges(empty, { ...valuesFromDeal(empty), value: '5' })).toBe(true);
  });

  it('spaces typed into an empty amount or date are not a change', () => {
    const empty = { title: 'Big deal', value: null, expectedCloseDate: null };
    const base = valuesFromDeal(empty);
    expect(hasChanges(empty, { ...base, value: '   ' })).toBe(false);
    expect(hasChanges(empty, { ...base, expectedCloseDate: '   ' })).toBe(false);
  });

  it('an unreadable amount counts as a change, so validation can report it', () => {
    expect(changedFields(stored, { ...start, value: 'abc' })).toEqual(['value']);
  });
});

describe('validateEditForm', () => {
  const start = valuesFromDeal(stored);

  it('checks only the fields that changed', () => {
    const odd = { title: 'x', value: 0, expectedCloseDate: null };
    // The stored title and amount would not pass today's rules, but they are not being changed.
    expect(
      validateEditForm(odd, { ...valuesFromDeal(odd), expectedCloseDate: '2027-01-01' }),
    ).toEqual({});
  });

  it('reports a changed field that is wrong', () => {
    expect(validateEditForm(stored, { ...start, title: 'a' }).title).toBeDefined();
    expect(validateEditForm(stored, { ...start, value: '0' }).value).toBeDefined();
    expect(validateEditForm(stored, { ...start, expectedCloseDate: '2026-02-30' })).toHaveProperty(
      'expectedCloseDate',
    );
    expect(validateEditForm(stored, { ...start, title: 'Fine' })).toEqual({});
  });
});

describe('toUpdateBody', () => {
  const start = valuesFromDeal(stored);

  it('contains only the changed fields', () => {
    expect(toUpdateBody(stored, { ...start, title: ' Renamed ' })).toEqual({ title: 'Renamed' });
    expect(toUpdateBody(stored, { ...start, value: '4000.25' })).toEqual({ value: 4000.25 });
    expect(Object.keys(toUpdateBody(stored, { ...start, value: '1' }))).toEqual(['value']);
  });

  it('a cleared amount or date is null, never an empty string', () => {
    expect(toUpdateBody(stored, { ...start, value: '' })).toEqual({ value: null });
    expect(toUpdateBody(stored, { ...start, expectedCloseDate: '' })).toEqual({
      expectedCloseDate: null,
    });
    expect(toUpdateBody(stored, { title: 'Big deal', value: '', expectedCloseDate: '' })).toEqual({
      value: null,
      expectedCloseDate: null,
    });
  });

  it('never contains the stage or the client', () => {
    const body = toUpdateBody(stored, {
      title: 'New',
      value: '1',
      expectedCloseDate: '2030-01-01',
    });
    expect(Object.keys(body).sort()).toEqual(['expectedCloseDate', 'title', 'value']);
  });

  it('refuses an unchanged form (no empty PATCH) and an invalid one', () => {
    expect(() => toUpdateBody(stored, start)).toThrow('There is nothing to update.');
    expect(() => toUpdateBody(stored, { ...start, title: 'a' })).toThrow();
    expect(() => toUpdateBody(stored, { ...start, value: 'abc' })).toThrow();
  });
});

describe('stage rules', () => {
  it('WON and LOST are final', () => {
    expect(isFinalStage('WON')).toBe(true);
    expect(isFinalStage('LOST')).toBe(true);
    for (const stage of ['NEW', 'QUALIFICATION', 'NEGOTIATION'] as const) {
      expect(isFinalStage(stage)).toBe(false);
    }
  });

  it('matches the API: open stages move anywhere, final ones only stay', () => {
    const all = ['NEW', 'QUALIFICATION', 'NEGOTIATION', 'WON', 'LOST'] as const;
    for (const from of all) {
      for (const to of all) {
        expect(canChangeStage(from, to)).toBe(from === to || (from !== 'WON' && from !== 'LOST'));
      }
    }
  });

  it('toStageBody is the stage and nothing else', () => {
    expect(toStageBody('WON')).toEqual({ stage: 'WON' });
    expect(() => toStageBody('DONE' as never)).toThrow();
  });
});

describe('fieldErrorsFromApi', () => {
  const bad = (...messages: string[]) =>
    new ApiError({ kind: 'validation', message: messages.join('; '), messages });

  it('puts each line on its field in friendly words', () => {
    const { fields, general } = fieldErrorsFromApi(
      bad(
        'title must be longer than or equal to 2 characters',
        'value must be a positive number',
        'stage must be one of the following values: NEW, QUALIFICATION, NEGOTIATION, WON, LOST',
        'expectedCloseDate must be a real calendar date',
        'clientId must be an integer number',
      ),
    );
    expect(fields).toEqual({
      title: 'The title must be at least 2 characters.',
      value: 'The amount must be greater than zero.',
      stage: 'Choose a stage.',
      expectedCloseDate: 'Enter a real date as YYYY-MM-DD.',
      clientId: 'Choose a client.',
    });
    expect(general).toEqual([]);
  });

  it('knows the other wordings of the same rules', () => {
    const one = (line: string) => Object.values(fieldErrorsFromApi(bad(line)).fields)[0];
    expect(one('title must be shorter than or equal to 100 characters')).toBe(
      'The title must be at most 100 characters.',
    );
    expect(one('title must be a string')).toBe('Enter the deal title.');
    expect(one('value must be a number conforming to the specified constraints')).toBe(
      'Use a positive amount with at most 2 decimal places.',
    );
    expect(one('expectedCloseDate must be a date in YYYY-MM-DD format')).toBe(
      'Enter a real date as YYYY-MM-DD.',
    );
  });

  it('the first line for a field wins; unknown lines stay general and capitalized', () => {
    const { fields, general } = fieldErrorsFromApi(
      bad(
        'title must be a string',
        'title must be longer than or equal to 2 characters',
        'property foo should not exist',
      ),
    );
    expect(fields.title).toBe('Enter the deal title.');
    expect(general).toEqual(['Property foo should not exist']);
  });

  it('a field line with an unknown rule keeps the API text', () => {
    expect(fieldErrorsFromApi(bad('value is cursed')).fields.value).toBe('Value is cursed');
  });

  it('a line that only starts like a field name is not that field', () => {
    const { fields, general } = fieldErrorsFromApi(bad('titles are odd', 'clientIdx is odd'));
    expect(fields).toEqual({});
    expect(general).toHaveLength(2);
  });

  it('uses the message when there is no list, and ignores other kinds of error', () => {
    const single = new ApiError({ kind: 'validation', message: 'Request body must contain x' });
    expect(fieldErrorsFromApi(single).general).toEqual(['Request body must contain x']);
    for (const kind of ['server', 'not_found', 'conflict', 'network'] as ApiErrorKind[]) {
      const out = fieldErrorsFromApi(new ApiError({ kind, message: 'title must be a string' }));
      expect(out).toEqual({ fields: {}, general: [] });
    }
  });
});

describe('isUnknownOutcome', () => {
  it('is true for network, timeout and 5xx only', () => {
    const unknown: ApiErrorKind[] = ['network', 'timeout', 'server'];
    const known: ApiErrorKind[] = [
      'validation',
      'unauthorized',
      'forbidden',
      'not_found',
      'conflict',
      'client_error',
      'canceled',
      'unknown',
    ];
    for (const kind of unknown) {
      expect(isUnknownOutcome(new ApiError({ kind, message: '' }))).toBe(true);
    }
    for (const kind of known) {
      expect(isUnknownOutcome(new ApiError({ kind, message: '' }))).toBe(false);
    }
  });
});
