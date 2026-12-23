import { describe, expect, it } from 'vitest';
import {
  CLIENT_PICK_LIMIT,
  incompleteNote,
  pickerKey,
  pickerQuery,
  toPicked,
} from '@/features/deals/deal-client-picker';

describe('pickerQuery', () => {
  it('asks for the first 100 by name, A to Z, with no search by default', () => {
    expect(CLIENT_PICK_LIMIT).toBe(100);
    expect(pickerQuery('')).toEqual({ limit: 100, sort: 'name', order: 'asc' });
  });

  it('sends a typed search trimmed, and drops a blank one', () => {
    expect(pickerQuery('  acme ')).toEqual({
      limit: 100,
      sort: 'name',
      order: 'asc',
      search: 'acme',
    });
    expect(pickerQuery('   ')).not.toHaveProperty('search');
  });
});

describe('pickerKey', () => {
  it('differs for a different search, and is the same for the same one', () => {
    expect(pickerKey('a')).not.toBe(pickerKey('b'));
    expect(pickerKey('a')).toBe(pickerKey(' a '));
    expect(pickerKey('')).toBe(pickerKey('   '));
  });
});

describe('incompleteNote', () => {
  it('is silent when the list is the whole answer: 100 of 100 and fewer', () => {
    expect(incompleteNote({ total: 100 }, 100, '')).toBeNull();
    expect(incompleteNote({ total: 3 }, 3, '')).toBeNull();
    expect(incompleteNote({ total: 0 }, 0, '')).toBeNull();
  });

  it('warns when there are more than were loaded: 100 of 101', () => {
    expect(incompleteNote({ total: 101 }, 100, '')).toBe(
      'Showing the first 100 of 101 clients. Type a name to find the others.',
    );
  });

  it('words the warning differently while a search is active', () => {
    expect(incompleteNote({ total: 250 }, 100, 'ac')).toBe(
      'Showing the first 100 of 250 clients that match. Type more to narrow the list.',
    );
    expect(incompleteNote({ total: 250 }, 100, '   ')).toContain('Type a name');
  });
});

describe('toPicked', () => {
  it('keeps only the id and the name', () => {
    expect(toPicked({ id: 4, name: 'Acme', ...{ email: 'x@y.z' } })).toEqual({
      id: 4,
      name: 'Acme',
    });
  });
});
