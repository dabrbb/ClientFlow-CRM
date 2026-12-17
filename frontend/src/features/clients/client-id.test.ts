import { describe, expect, it } from 'vitest';
import { parseClientId } from '@/features/clients/client-id';

describe('parseClientId', () => {
  it('accepts plain positive whole numbers', () => {
    expect(parseClientId('1')).toBe(1);
    expect(parseClientId('42')).toBe(42);
    expect(parseClientId('9007199254740991')).toBe(9007199254740991);
  });

  it.each([
    'abc',
    '',
    '0',
    '007',
    '-1',
    '+1',
    '1.5',
    '1e3',
    '0x10',
    ' 5',
    '5 ',
    '1/2',
    '１２',
    '9007199254740992',
    '99999999999999999999',
  ])('rejects %j', (raw) => {
    expect(parseClientId(raw)).toBeNull();
  });

  it('rejects anything that is not a string', () => {
    for (const raw of [undefined, null, 5, true, ['1'], {}]) expect(parseClientId(raw)).toBeNull();
  });
});
