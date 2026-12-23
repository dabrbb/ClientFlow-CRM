import { describe, expect, it } from 'vitest';
import { parseId } from '@/lib/parse-id';

describe('parseId', () => {
  it('accepts plain positive whole numbers', () => {
    expect([parseId('1'), parseId('42'), parseId('9007199254740991')]).toEqual([
      1, 42, 9007199254740991,
    ]);
  });

  it.each(['abc', '', '0', '007', '-1', '+1', '1.5', '1e3', '0x10', ' 5', '5 ', '１２'])(
    'rejects %j',
    (raw) => {
      expect(parseId(raw)).toBeNull();
    },
  );

  it('rejects anything that is not a string', () => {
    for (const raw of [5, null, undefined, {}, ['1'], true]) expect(parseId(raw)).toBeNull();
  });

  it('honours the upper bound: the bound itself is fine, one more is not', () => {
    expect(parseId('100', 100)).toBe(100);
    expect(parseId('101', 100)).toBeNull();
  });
});
