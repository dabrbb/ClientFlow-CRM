import { describe, expect, it } from 'vitest';
import {
  EMPTY_CLIENT_FORM,
  fieldErrorsFromApi,
  isUnknownOutcome,
  isValidClientForm,
  pageAfterCreate,
  toCreateBody,
  validateClientForm,
  type ClientFormValues,
} from '@/features/clients/client-form';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const form = (overrides: Partial<ClientFormValues> = {}): ClientFormValues => ({
  ...EMPTY_CLIENT_FORM,
  name: 'Acme Ltd',
  ...overrides,
});
const apiError = (kind: ApiErrorKind, status?: number, messages: string[] = [], message = 'text') =>
  new ApiError({ kind, status, message, messages });

describe('validateClientForm: name', () => {
  it('is required, also when it is only spaces', () => {
    expect(validateClientForm(form({ name: '' })).name).toBe('Enter the client name.');
    expect(validateClientForm(form({ name: '     ' })).name).toBe('Enter the client name.');
    expect(validateClientForm(form({ name: '\t\n ' })).name).toBe('Enter the client name.');
  });

  it('1 character is too short, 2 is fine (after trimming)', () => {
    expect(validateClientForm(form({ name: 'A' })).name).toMatch(/at least 2/);
    expect(validateClientForm(form({ name: ' A ' })).name).toMatch(/at least 2/);
    expect(validateClientForm(form({ name: 'Ab' })).name).toBeUndefined();
    expect(validateClientForm(form({ name: '  Ab  ' })).name).toBeUndefined();
  });

  it('100 characters is fine, 101 is too long; spaces around do not count', () => {
    expect(validateClientForm(form({ name: 'a'.repeat(100) })).name).toBeUndefined();
    expect(validateClientForm(form({ name: ` ${'a'.repeat(100)} ` })).name).toBeUndefined();
    expect(validateClientForm(form({ name: 'a'.repeat(101) })).name).toMatch(/at most 100/);
  });

  it('inner spaces are kept and counted', () => {
    expect(validateClientForm(form({ name: 'A B' })).name).toBeUndefined();
    expect(validateClientForm(form({ name: 'a' + ' '.repeat(98) + 'b' })).name).toBeUndefined();
    expect(validateClientForm(form({ name: 'a' + ' '.repeat(99) + 'b' })).name).toMatch(/at most/);
  });

  it('accepts Unicode names (Cyrillic, accents, CJK)', () => {
    for (const name of ['Ромашка', 'Žluťoučký kůň', 'Müller & Söhne', '株式会社', 'Acme™']) {
      expect(validateClientForm(form({ name })).name).toBeUndefined();
    }
  });

  it('counts UTF-16 units like the API: one emoji is 2, so it passes the minimum', () => {
    expect('😀'.length).toBe(2);
    expect(validateClientForm(form({ name: '😀' })).name).toBeUndefined();
    expect(validateClientForm(form({ name: '😀'.repeat(50) })).name).toBeUndefined();
    expect(validateClientForm(form({ name: '😀'.repeat(51) })).name).toMatch(/at most/);
  });
});

describe('validateClientForm: email', () => {
  it('is optional: blank or spaces only is fine', () => {
    expect(validateClientForm(form({ email: '' })).email).toBeUndefined();
    expect(validateClientForm(form({ email: '   ' })).email).toBeUndefined();
  });

  it.each([
    'a@b.co',
    'office@acme.com',
    'first.last+tag@sub.example.org',
    ' padded@example.com ',
    'ünï@exämple.de',
    'a@b.c',
    'user@localhost.localdomain',
  ])('accepts %j (a loose check, the API decides the rest)', (email) => {
    expect(validateClientForm(form({ email })).email).toBeUndefined();
  });

  it.each(['plain', '@b.co', 'a@', 'a@b', 'a@@b.co', 'a b@c.co', 'a@b .co', 'a@b.', 'a@.co@x'])(
    'rejects the obvious typo %j',
    (email) => {
      expect(validateClientForm(form({ email })).email).toMatch(/valid email/);
    },
  );
});

describe('validateClientForm: phone', () => {
  it('is optional: blank or spaces only is fine', () => {
    expect(validateClientForm(form({ phone: '' })).phone).toBeUndefined();
    expect(validateClientForm(form({ phone: '    ' })).phone).toBeUndefined();
  });

  it('4 characters is too short, 5 is fine, 30 is fine, 31 is too long', () => {
    expect(validateClientForm(form({ phone: '1234' })).phone).toMatch(/at least 5/);
    expect(validateClientForm(form({ phone: '12345' })).phone).toBeUndefined();
    expect(validateClientForm(form({ phone: '1'.repeat(30) })).phone).toBeUndefined();
    expect(validateClientForm(form({ phone: '1'.repeat(31) })).phone).toMatch(/at most 30/);
  });

  it('trims before counting', () => {
    expect(validateClientForm(form({ phone: '  1234  ' })).phone).toMatch(/at least 5/);
    expect(validateClientForm(form({ phone: `  ${'1'.repeat(30)}  ` })).phone).toBeUndefined();
  });

  it('accepts the usual phone shapes', () => {
    for (const phone of ['+34 600 000 000', '(555) 123-4567', '8 800 555-35-35', '+7 (495) 123']) {
      expect(validateClientForm(form({ phone })).phone).toBeUndefined();
    }
  });
});

describe('validateClientForm: whole form', () => {
  it('a valid form has no errors', () => {
    expect(validateClientForm(form())).toEqual({});
    expect(isValidClientForm(form({ email: 'a@b.co', phone: '12345' }))).toBe(true);
  });

  it('reports every wrong field at once', () => {
    const errors = validateClientForm({ name: '', email: 'x', phone: '1' });
    expect(Object.keys(errors).sort()).toEqual(['email', 'name', 'phone']);
    expect(isValidClientForm({ name: '', email: 'x', phone: '1' })).toBe(false);
  });

  it('an empty form fails only on the name', () => {
    expect(Object.keys(validateClientForm(EMPTY_CLIENT_FORM))).toEqual(['name']);
  });
});

describe('toCreateBody', () => {
  it('trims everything', () => {
    expect(toCreateBody({ name: '  Acme  ', email: ' a@b.co ', phone: ' 12345 ' })).toEqual({
      name: 'Acme',
      email: 'a@b.co',
      phone: '12345',
    });
  });

  it('leaves out blank optional fields instead of sending ""', () => {
    const body = toCreateBody({ name: 'Acme', email: '', phone: '   ' });
    expect(body).toEqual({ name: 'Acme' });
    expect('email' in body).toBe(false);
    expect('phone' in body).toBe(false);
    expect(toCreateBody({ name: 'Acme', email: 'a@b.co', phone: '' })).toEqual({
      name: 'Acme',
      email: 'a@b.co',
    });
  });

  it('never carries a status or a user', () => {
    expect(Object.keys(toCreateBody({ name: 'Acme', email: 'a@b.co', phone: '12345' }))).toEqual([
      'name',
      'email',
      'phone',
    ]);
  });

  it('does not change its input', () => {
    const input = { name: ' Acme ', email: '', phone: '' };
    toCreateBody(input);
    expect(input).toEqual({ name: ' Acme ', email: '', phone: '' });
  });
});

describe('fieldErrorsFromApi', () => {
  it('puts each message on the field it starts with, capitalized', () => {
    const result = fieldErrorsFromApi(
      apiError('validation', 400, [
        'name must be longer than or equal to 2 characters',
        'email must be an email',
        'phone must be shorter than or equal to 30 characters',
      ]),
    );
    expect(result.fields).toEqual({
      name: 'The name must be at least 2 characters.',
      email: 'Enter a valid email address, like name@example.com.',
      phone: 'The phone must be at most 30 characters.',
    });
    expect(result.general).toEqual([]);
  });

  it('the first message of a field wins; the others are not lost for other fields', () => {
    const result = fieldErrorsFromApi(
      apiError('validation', 400, [
        'name must be a string',
        'name must be longer than or equal to 2 characters',
        'email must be an email',
      ]),
    );
    expect(result.fields.name).toBe('Enter the client name.');
    expect(result.fields.email).toBe('Enter a valid email address, like name@example.com.');
  });

  it('a line about no known field is general', () => {
    const result = fieldErrorsFromApi(
      apiError('validation', 400, ['property status should not exist', 'email must be an email']),
    );
    expect(result.general).toEqual(['Property status should not exist']);
    expect(result.fields).toEqual({ email: 'Enter a valid email address, like name@example.com.' });
  });

  it('a field name is matched as a word: "nameless" or "emailing" is not a field', () => {
    const result = fieldErrorsFromApi(
      apiError('validation', 400, ['nameless thing', 'emailing is off']),
    );
    expect(result.fields).toEqual({});
    expect(result.general).toHaveLength(2);
  });

  it('a validation error with no list falls back to its message as general', () => {
    expect(fieldErrorsFromApi(apiError('validation', 400, [], 'Bad input')).general).toEqual([
      'Bad input',
    ]);
  });

  it.each([
    'forbidden',
    'unauthorized',
    'server',
    'network',
    'timeout',
    'conflict',
    'not_found',
    'unknown',
  ] as const)('%s has nothing to say about fields', (kind) => {
    expect(fieldErrorsFromApi(apiError(kind, undefined, ['name must be x']))).toEqual({
      fields: {},
      general: [],
    });
  });
});

describe('isUnknownOutcome', () => {
  it.each([
    ['network', undefined],
    ['timeout', undefined],
    ['server', 500],
    ['server', 502],
    ['server', 503],
    ['server', 504],
  ] as const)('%s %s: the client may exist', (kind, status) => {
    expect(isUnknownOutcome(apiError(kind, status))).toBe(true);
  });

  it.each([
    ['validation', 400],
    ['unauthorized', 401],
    ['forbidden', 403],
    ['not_found', 404],
    ['conflict', 409],
    ['client_error', 429],
    ['canceled', undefined],
    ['unknown', undefined],
  ] as const)('%s %s: an answer from the API, nothing was created', (kind, status) => {
    expect(isUnknownOutcome(apiError(kind, status))).toBe(false);
  });
});

describe('pageAfterCreate', () => {
  it('the new client goes last: total + 1 over the page size, rounded up', () => {
    expect(pageAfterCreate({ total: 0 }, 10)).toBe(1);
    expect(pageAfterCreate({ total: 5 }, 10)).toBe(1);
    expect(pageAfterCreate({ total: 9 }, 10)).toBe(1); // the 10th fits on page 1
    expect(pageAfterCreate({ total: 10 }, 10)).toBe(2); // the 11th opens page 2
    expect(pageAfterCreate({ total: 19 }, 10)).toBe(2);
    expect(pageAfterCreate({ total: 20 }, 10)).toBe(3);
    expect(pageAfterCreate({ total: 23 }, 10)).toBe(3);
  });

  it('follows the page size', () => {
    expect(pageAfterCreate({ total: 24 }, 25)).toBe(1);
    expect(pageAfterCreate({ total: 25 }, 25)).toBe(2);
    expect(pageAfterCreate({ total: 49 }, 50)).toBe(1);
    expect(pageAfterCreate({ total: 50 }, 50)).toBe(2);
  });

  it('is never below 1, also for odd input', () => {
    expect(pageAfterCreate({ total: 0 }, 0)).toBe(1);
    expect(pageAfterCreate({ total: -5 }, 10)).toBe(1);
    expect(pageAfterCreate({ total: 3 }, -10)).toBe(4);
    expect(pageAfterCreate({ total: 3 }, 2.9)).toBe(2);
  });
});

describe('friendly field messages', () => {
  const one = (field: string, line: string) =>
    fieldErrorsFromApi(apiError('validation', 400, [line])).fields[field as 'name'];

  it.each([
    [
      'name',
      'name must be longer than or equal to 2 characters',
      'The name must be at least 2 characters.',
    ],
    [
      'name',
      'name must be shorter than or equal to 100 characters',
      'The name must be at most 100 characters.',
    ],
    ['name', 'name must be a string', 'Enter the client name.'],
    ['name', 'name should not be empty', 'Enter the client name.'],
    ['email', 'email must be an email', 'Enter a valid email address, like name@example.com.'],
    ['email', 'email must be a string', 'Enter a valid email.'],
    [
      'phone',
      'phone must be longer than or equal to 5 characters',
      'The phone must be at least 5 characters.',
    ],
    [
      'phone',
      'phone must be shorter than or equal to 30 characters',
      'The phone must be at most 30 characters.',
    ],
    ['phone', 'phone must be a string', 'Enter a valid phone.'],
    ['phone', 'phone should not be empty', 'Enter the phone or leave it blank.'],
  ])('%s: "%s"', (field, line, expected) => {
    expect(one(field, line)).toBe(expected);
  });

  it('uses the number the server gave, not a fixed one', () => {
    expect(one('name', 'name must be longer than or equal to 3 characters')).toBe(
      'The name must be at least 3 characters.',
    );
  });

  it('keeps an unknown message of a known field as the server said it, capitalized', () => {
    expect(one('email', 'email must be unique')).toBe('Email must be unique');
    expect(one('name', 'name contains forbidden words')).toBe('Name contains forbidden words');
  });

  it('a longer sentence that merely contains a length rule is not rewritten', () => {
    expect(one('name', 'name and email must be longer than or equal to 3 characters')).toBe(
      'Name and email must be longer than or equal to 3 characters',
    );
    expect(one('name', 'name x email must be longer than or equal to 3 characters')).toBe(
      'Name x email must be longer than or equal to 3 characters',
    );
  });

  it('a message that only looks like a length rule is not rewritten', () => {
    expect(one('email', 'email must be longer than or equal to x characters')).toBe(
      'Email must be longer than or equal to x characters',
    );
  });
});
