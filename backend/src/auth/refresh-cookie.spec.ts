import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { readRefreshCookie, RefreshCookie } from './refresh-cookie';

describe('readRefreshCookie', () => {
  const read = (cookie?: string) => readRefreshCookie({ headers: { cookie } } as Request);

  it('finds the token among other cookies', () => {
    expect(read('cf_refresh=a.b.c')).toBe('a.b.c');
    expect(read('theme=x; cf_refresh=a.b.c; other=1')).toBe('a.b.c');
  });

  it.each([undefined, '', 'cf_refresh=', 'cf_refresh', 'xcf_refresh=a', 'other=cf_refresh=a'])(
    'finds nothing in %p',
    (cookie) => {
      expect(read(cookie)).toBeNull();
    },
  );
});

describe('RefreshCookie', () => {
  const jwt = new JwtService({ secret: 'secret' });

  it.each([
    [undefined, true],
    ['true', true],
    ['false', false],
  ])('REFRESH_COOKIE_SECURE=%s gives secure: %s', (value, secure) => {
    const cookies = new RefreshCookie({ get: () => value } as unknown as ConfigService, jwt);
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };
    const options = { httpOnly: true, sameSite: 'strict', secure, path: '/auth' };

    cookies.clear(res as unknown as Response);
    expect(res.clearCookie).toHaveBeenCalledWith('cf_refresh', options);

    const token = jwt.sign({ sub: 1, exp: 2_000_000_000 });
    cookies.set(res as unknown as Response, token);
    expect(res.cookie).toHaveBeenCalledWith('cf_refresh', token, {
      ...options,
      expires: new Date(2_000_000_000_000),
    });
  });
});
