import { INestApplication } from '@nestjs/common';
import { findCorsOriginProblem, parseCorsOrigins, setupCors } from './cors';

describe('parseCorsOrigins', () => {
  it.each([undefined, '', '   '])('treats %p as "CORS off"', (raw) => {
    expect(parseCorsOrigins(raw)).toEqual([]);
  });

  it('returns a single origin', () => {
    expect(parseCorsOrigins('http://localhost:5173')).toEqual(['http://localhost:5173']);
  });

  it('splits a list, trims spaces and drops duplicates', () => {
    expect(
      parseCorsOrigins(' http://localhost:5173 , http://127.0.0.1:5173,http://localhost:5173 '),
    ).toEqual(['http://localhost:5173', 'http://127.0.0.1:5173']);
  });

  it('accepts https and an origin without a port', () => {
    expect(parseCorsOrigins('https://crm.example.com')).toEqual(['https://crm.example.com']);
  });

  it.each([
    ['a wildcard', '*'],
    ['a wildcard inside a list', 'http://localhost:5173,*'],
    ['a wildcard subdomain', 'https://*.example.com'],
    ['a path', 'http://localhost:5173/app'],
    ['a trailing slash', 'http://localhost:5173/'],
    ['credentials', 'http://user:pass@localhost:5173'],
    ['a missing scheme', 'localhost:5173'],
    ['a non-HTTP scheme', 'ftp://localhost:5173'],
    ['the literal null origin', 'null'],
    ['an upper-case host', 'http://LOCALHOST:5173'],
    ['an explicit default port', 'http://localhost:80'],
    ['a doubled comma', 'http://localhost:5173,,http://127.0.0.1:5173'],
    ['a trailing comma', 'http://localhost:5173,'],
    ['plain text', 'anything'],
  ])('rejects %s', (_label, raw) => {
    expect(() => parseCorsOrigins(raw)).toThrow(/CORS_ORIGIN/);
  });

  it('names the offending entry and not the valid ones', () => {
    const problem = findCorsOriginProblem('http://localhost:5173,http://bad.example.com/x');

    expect(problem).toContain('http://bad.example.com/x');
    expect(problem).not.toContain('http://localhost:5173,');
  });
});

describe('setupCors', () => {
  // An undefined argument falls back to process.env.CORS_ORIGIN; keep the machine's value out.
  const savedCorsOrigin = process.env.CORS_ORIGIN;
  beforeEach(() => {
    delete process.env.CORS_ORIGIN;
  });
  afterEach(() => {
    if (savedCorsOrigin !== undefined) process.env.CORS_ORIGIN = savedCorsOrigin;
  });

  it('falls back to the CORS_ORIGIN environment variable when no value is passed', () => {
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    const { app, enableCors } = createApp();

    expect(setupCors(app)).toBe(true);
    expect(enableCors).toHaveBeenCalledWith(
      expect.objectContaining({ origin: ['http://localhost:5173'] }),
    );
  });

  const createApp = () => {
    const enableCors = jest.fn();
    return { app: { enableCors } as unknown as INestApplication, enableCors };
  };

  it('enables CORS for exactly the configured origins, with the refresh cookie', () => {
    const { app, enableCors } = createApp();

    expect(setupCors(app, 'http://localhost:5173,http://127.0.0.1:5173')).toBe(true);

    expect(enableCors).toHaveBeenCalledTimes(1);
    expect(enableCors).toHaveBeenCalledWith({
      origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      credentials: true,
    });
  });

  it.each([undefined, '', '  '])('does nothing for %p', (raw) => {
    const { app, enableCors } = createApp();

    expect(setupCors(app, raw)).toBe(false);
    expect(enableCors).not.toHaveBeenCalled();
  });

  it.each(['*', 'http://localhost:5173/', 'localhost'])(
    'throws for the invalid value "%s" instead of opening the API',
    (raw) => {
      const { app, enableCors } = createApp();

      expect(() => setupCors(app, raw)).toThrow(/CORS_ORIGIN/);
      expect(enableCors).not.toHaveBeenCalled();
    },
  );
});
