import { describe, expect, it } from 'vitest';
import { parseDealId } from '@/features/deals/deal-id';
import { MAX_DEAL_ID } from '@/lib/api/endpoints/deals';

describe('parseDealId', () => {
  it('accepts plain positive whole numbers up to the database limit', () => {
    expect(parseDealId('1')).toBe(1);
    expect(parseDealId('42')).toBe(42);
    expect(parseDealId('2147483647')).toBe(2_147_483_647);
    expect(MAX_DEAL_ID).toBe(2_147_483_647);
  });

  it.each([
    '2147483648',
    '9007199254740991',
    '9007199254740992',
    '99999999999999999999',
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
  ])('rejects %j', (raw) => {
    expect(parseDealId(raw)).toBeNull();
  });
});
