import { describe, expect, it } from 'vitest';
import { env, readApiUrl } from '@/lib/env';

describe('readApiUrl', () => {
  it('accepts http and https URLs and strips trailing slashes', () => {
    expect(readApiUrl('http://localhost:3000')).toBe('http://localhost:3000');
    expect(readApiUrl('https://api.example.com/')).toBe('https://api.example.com');
    expect(readApiUrl('  http://localhost:3000//  ')).toBe('http://localhost:3000');
  });

  it.each([undefined, '', '   '])('rejects a missing value (%j)', (value) => {
    expect(() => readApiUrl(value)).toThrow(/VITE_API_URL is not set/);
  });

  it('accepts a path on the same address, but not one that names another host', () => {
    expect(readApiUrl('/api')).toBe('/api');
    expect(readApiUrl(' /api/ ')).toBe('/api');
    expect(() => readApiUrl('//evil.com')).toThrow();
    expect(() => readApiUrl('/')).toThrow();
  });

  it('rejects text that is not a URL', () => {
    expect(() => readApiUrl('not a url')).toThrow();
  });

  it('rejects other protocols', () => {
    expect(() => readApiUrl('ftp://localhost')).toThrow();
    expect(() => readApiUrl('javascript:alert(1)')).toThrow();
  });
});

describe('env', () => {
  it('reads VITE_API_URL from the test configuration, not from a local .env', () => {
    expect(env.API_URL).toBe('http://api.test');
  });
});
