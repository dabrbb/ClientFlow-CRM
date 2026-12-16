import { describe, expect, it } from 'vitest';
import {
  FIELD_IDS,
  FIELD_ORDER,
  errorId,
  firstErrorField,
  hintId,
  shownErrors,
} from '@/features/clients/create-client-form-state';

const bad = { name: '', email: 'nope', phone: '12' };
const base = { values: bad, touched: {}, submitted: false, server: {} };

describe('shownErrors', () => {
  it('shows nothing for a form nobody has touched or submitted', () => {
    expect(shownErrors(base)).toEqual({});
  });

  it('shows the error of a field only after that field was left', () => {
    const shown = shownErrors({ ...base, touched: { email: true } });
    expect(Object.keys(shown)).toEqual(['email']);
    expect(shown.email).toMatch(/valid email/);
  });

  it('a touched field that is fine shows nothing', () => {
    expect(
      shownErrors({
        ...base,
        values: { name: 'Acme', email: '', phone: '' },
        touched: { name: true },
      }),
    ).toEqual({});
  });

  it('after the first submit attempt every wrong field shows its error', () => {
    const shown = shownErrors({ ...base, submitted: true });
    expect(Object.keys(shown).sort()).toEqual(['email', 'name', 'phone']);
  });

  it('follows the value: an error disappears as soon as the value is fixed', () => {
    const fixed = { name: 'Acme', email: 'a@b.co', phone: '12345' };
    expect(shownErrors({ ...base, values: fixed, submitted: true })).toEqual({});
  });

  it('an API message for a field is shown at once, without touch or submit', () => {
    expect(
      shownErrors({
        values: { name: 'Acme', email: 'a@b.co', phone: '' },
        touched: {},
        submitted: false,
        server: { email: 'Email must be an email' },
      }),
    ).toEqual({ email: 'Email must be an email' });
  });

  it('an API message wins over the local one for the same field', () => {
    const shown = shownErrors({ ...base, submitted: true, server: { name: 'Name is taken' } });
    expect(shown.name).toBe('Name is taken');
    expect(shown.email).toMatch(/valid email/);
  });
});

describe('firstErrorField', () => {
  it('is the first wrong field in the order of the form', () => {
    expect(firstErrorField({ phone: 'x', email: 'y' })).toBe('email');
    expect(firstErrorField({ phone: 'x', name: 'z', email: 'y' })).toBe('name');
    expect(firstErrorField({ phone: 'x' })).toBe('phone');
  });

  it('is null when nothing is wrong', () => {
    expect(firstErrorField({})).toBeNull();
  });
});

describe('ids', () => {
  it('every field has its own id, error id and hint id', () => {
    expect(FIELD_ORDER).toEqual(['name', 'email', 'phone']);
    const all = FIELD_ORDER.flatMap((field) => [FIELD_IDS[field], errorId(field), hintId(field)]);
    expect(new Set(all).size).toBe(9);
  });
});
