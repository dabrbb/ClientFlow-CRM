import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Request, Response } from 'express';

export const REFRESH_COOKIE = 'cf_refresh';
// Sent only to the routes that need it. nginx.conf rewrites this path to /api/auth for the web app.
const COOKIE_PATH = '/auth';

// A signed JWT has only URL-safe characters and dots, so there is nothing to decode.
export function readRefreshCookie(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === REFRESH_COOKIE && value) return value;
  }
  return null;
}

// The refresh token as a cookie that scripts of the page cannot read.
@Injectable()
export class RefreshCookie {
  private readonly options: CookieOptions;

  constructor(
    configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {
    this.options = {
      httpOnly: true,
      sameSite: 'strict',
      // On unless it is turned off on purpose: browsers drop a Secure cookie on a plain http address.
      secure: configService.get<string>('REFRESH_COOKIE_SECURE') !== 'false',
      path: COOKIE_PATH,
    };
  }

  // The cookie lives exactly as long as the token in it.
  set(res: Response, refreshToken: string): void {
    const { exp } = this.jwtService.decode<{ exp: number }>(refreshToken);
    res.cookie(REFRESH_COOKIE, refreshToken, { ...this.options, expires: new Date(exp * 1000) });
  }

  // A browser removes a cookie only when the attributes are the same.
  clear(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, this.options);
  }
}
