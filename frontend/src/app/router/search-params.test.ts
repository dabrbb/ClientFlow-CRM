import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';
import { parseSearch, stringifySearch } from '@/app/router/search-params';
import { validateClientsSearch } from '@/features/clients/clients-query';
import { validateLoginSearch } from '@/lib/auth/safe-redirect';

describe('parseSearch', () => {
  it('keeps every value as the text in the URL', () => {
    expect(parseSearch('?search=123&a=true&b=null&c=1.50&d=007&e=1e3&f=%7B%22x%22%3A1%7D')).toEqual(
      {
        search: '123',
        a: 'true',
        b: 'null',
        c: '1.50',
        d: '007',
        e: '1e3',
        f: '{"x":1}',
      },
    );
  });

  it('the default parser would have damaged them', () => {
    expect(defaultParseSearch('?search=1.50')).toEqual({ search: 1.5 });
    expect(defaultParseSearch('?search=null')).toEqual({ search: null });
  });

  it('works with and without the leading question mark, and on an empty string', () => {
    expect(parseSearch('a=1')).toEqual({ a: '1' });
    expect(parseSearch('?a=1')).toEqual({ a: '1' });
    expect(parseSearch('')).toEqual({});
    expect(parseSearch('?')).toEqual({});
  });

  it('collects repeated keys in order', () => {
    expect(parseSearch('?page=2&page=3&page=4')).toEqual({ page: ['2', '3', '4'] });
  });

  it('decodes plus, percent escapes and unicode', () => {
    expect(parseSearch('?search=a+b%26c%25%20Zo%C3%AB')).toEqual({ search: 'a b&c% Zoë' });
  });

  it('keeps a key with no value as an empty string, and survives broken escapes', () => {
    expect(parseSearch('?flag&x=')).toEqual({ flag: '', x: '' });
    expect(() => parseSearch('?x=%zz%')).not.toThrow();
  });

  it('a __proto__ key stays data and does not touch Object.prototype', () => {
    const parsed = parseSearch('?__proto__=polluted&constructor=x');
    expect(Object.keys(parsed)).toEqual(['__proto__', 'constructor']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(parsed)).toBeNull();
  });
});

describe('stringifySearch', () => {
  it('writes strings, numbers and booleans, skips undefined and null', () => {
    expect(stringifySearch({ page: 2, search: 'acme', ok: true, none: undefined, nil: null })).toBe(
      '?page=2&search=acme&ok=true',
    );
  });

  it('returns an empty string for nothing', () => {
    expect(stringifySearch({})).toBe('');
    expect(stringifySearch({ a: undefined })).toBe('');
  });

  it('does not quote text that looks like JSON (the default does)', () => {
    expect(stringifySearch({ search: '123' })).toBe('?search=123');
    expect(defaultStringifySearch({ search: '123' })).toBe('?search=%22123%22');
  });

  it('encodes special characters and writes repeated values for arrays', () => {
    expect(stringifySearch({ search: 'a&b=c #1 Zoë' })).toBe('?search=a%26b%3Dc+%231+Zo%C3%AB');
    expect(stringifySearch({ page: ['1', '2'] })).toBe('?page=1&page=2');
  });

  it('round-trips awkward text exactly', () => {
    for (const text of [
      '123',
      '1.50',
      'null',
      'true',
      '007',
      '1e3',
      '"q"',
      'a+b',
      '%',
      '日本',
      ' x ',
    ]) {
      expect(parseSearch(stringifySearch({ search: text })).search).toBe(text);
    }
  });
});

describe('with the other route that has a search: /login', () => {
  it('a redirect path is written and read the same as with the default functions', () => {
    for (const redirect of [
      '/clients',
      '/clients?page=2&search=a%20b',
      '/dashboard',
      '/a?b=c&d=e',
    ]) {
      expect(stringifySearch({ redirect })).toBe(defaultStringifySearch({ redirect }));
      expect(parseSearch(stringifySearch({ redirect }))).toEqual({ redirect });
      expect(parseSearch(defaultStringifySearch({ redirect }))).toEqual(
        defaultParseSearch(defaultStringifySearch({ redirect })),
      );
    }
  });
});

describe('together with validateClientsSearch', () => {
  it('a URL becomes a full valid state', () => {
    expect(
      validateClientsSearch(parseSearch('?page=3&limit=25&sort=name&order=asc&search=1.50')),
    ).toEqual({
      page: 3,
      limit: 25,
      search: '1.50',
      status: undefined,
      sort: 'name',
      order: 'asc',
    });
  });

  it('repeated and broken parameters fall back safely', () => {
    expect(
      validateClientsSearch(parseSearch('?page=abc&page=2&limit=7&status=x&sort=id')),
    ).toMatchObject({
      page: 1,
      limit: 10,
      status: undefined,
      sort: 'createdAt',
    });
  });
});

describe('with validateLoginSearch (open-redirect protection)', () => {
  it.each([
    '/' + String.fromCharCode(92) + 'evil.com',
    '//evil.com',
    'https://evil.com',
    'javascript:alert(1)',
    '/.//evil.com',
  ])('a hostile redirect %j is dropped after the new parser', (redirect) => {
    const raw = parseSearch(stringifySearch({ redirect }));
    expect(validateLoginSearch(raw)).toEqual({ redirect: undefined });
  });

  it('an in-app path survives the round trip', () => {
    const raw = parseSearch(stringifySearch({ redirect: '/clients?page=3&sort=name' }));
    expect(validateLoginSearch(raw)).toEqual({ redirect: '/clients?page=3&sort=name' });
  });
});
