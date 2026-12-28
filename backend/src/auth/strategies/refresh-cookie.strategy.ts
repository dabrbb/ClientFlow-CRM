import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { Strategy } from 'passport-jwt';
import type { JwtPayload, JwtRefreshPayload } from '../interfaces/jwt-payload.interface';
import { readRefreshCookie } from '../refresh-cookie';

// Checks the signature and the lifetime. Whether the token is still the current one is up to
// AuthService.
@Injectable()
export class RefreshCookieStrategy extends PassportStrategy(Strategy, 'jwt-refresh-cookie') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: readRefreshCookie,
      secretOrKey: configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      passReqToCallback: true,
    });
  }

  validate(req: Request, payload: JwtPayload): JwtRefreshPayload {
    return { ...payload, refreshToken: readRefreshCookie(req)! };
  }
}
