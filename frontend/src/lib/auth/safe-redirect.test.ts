import { describe, expect, it } from 'vitest';
import { sanitizeRedirect, validateLoginSearch } from '@/lib/auth/safe-redirect';

describe('sanitizeRedirect', () => {
  it.each([
    ['/dashboard', '/dashboard'],
    ['/clients?page=2&search=acme', '/clients?page=2&search=acme'],
    ['/clients/42#notes', '/clients/42#notes'],
    ['/', '/'],
    ['/a/../clients', '/clients'],
  ])('keeps the in-app path %s', (input, expected) => {
    expect(sanitizeRedirect(input)).toBe(expected);
  });

  it.each([
    ['an absolute URL', 'https://evil.com/'],
    ['a protocol-relative URL', '//evil.com'],
    ['a protocol-relative URL with a path', '//evil.com/dashboard'],
    ['a backslash variant', '/\\evil.com'],
    ['a backslash variant 2', '\\\\evil.com'],
    ['a tab hiding a double slash', '/\t/evil.com'],
    ['a newline hiding a double slash', '/\n/evil.com'],
    ['a carriage return', '/\r/evil.com'],
    ['a newline inside a harmless path', '/dash\nboard'],
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,<script>1</script>'],
    ['no leading slash', 'dashboard'],
    ['an empty string', ''],
    ['dot segments collapsing into //', '/.//evil.com'],
    ['dot-dot segments collapsing into //', '/..//evil.com'],
    ['a path that loops back to login', '/login'],
    ['login with a query', '/login?redirect=/clients'],
    ['login subpath', '/login/x'],
    ['an over-long value', `/${'a'.repeat(3000)}`],
  ])('rejects %s', (_name, input) => {
    expect(sanitizeRedirect(input)).toBeUndefined();
  });

  it.each([undefined, null, 5, {}, ['/dashboard'], true])('rejects a non-string (%j)', (input) => {
    expect(sanitizeRedirect(input)).toBeUndefined();
  });

  it('never returns something that starts with // or contains a scheme', () => {
    const inputs = ['/%2F/evil.com', '/%5Cevil.com', '/.//evil.com', '/..//evil.com', '/a//b'];
    for (const input of inputs) {
      const out = sanitizeRedirect(input);
      if (out !== undefined) {
        expect(out.startsWith('//')).toBe(false);
        expect(out.startsWith('/')).toBe(true);
        expect(new URL(out, 'http://app.invalid').origin).toBe('http://app.invalid');
      }
    }
  });
});

describe('validateLoginSearch', () => {
  it('always returns the redirect key, so the raw value cannot survive the router merge', () => {
    const result = validateLoginSearch({ redirect: '//evil.com', other: 'x' });
    expect('redirect' in result).toBe(true);
    expect(result.redirect).toBeUndefined();
    expect(Object.keys(result)).toEqual(['redirect']);
  });

  it('keeps a safe path', () => {
    expect(validateLoginSearch({ redirect: '/clients?page=2' })).toEqual({
      redirect: '/clients?page=2',
    });
  });
});
