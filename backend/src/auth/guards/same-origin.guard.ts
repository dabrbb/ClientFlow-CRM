import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { parseCorsOrigins } from 'src/config/cors';

// For the routes that set or read the refresh cookie. The browser attaches a cookie by itself, so
// another site could make a visitor's browser call them; browsers name the calling site in Origin.
// Allowed are the address the request came to and the origins of CORS_ORIGIN.
@Injectable()
export class SameOriginGuard implements CanActivate {
  private readonly allowed: string[];

  constructor(configService: ConfigService) {
    this.allowed = parseCorsOrigins(configService.get<string>('CORS_ORIGIN'));
  }

  canActivate(context: ExecutionContext): boolean {
    const { origin, host } = context.switchToHttp().getRequest<Request>().headers;

    // Not a browser: every browser sends Origin with a POST. There is no cookie to abuse then.
    if (origin === undefined) return true;

    // The scheme is not compared: behind a proxy that ends HTTPS the API sees plain http.
    if (origin.replace(/^https?:\/\//, '') === host || this.allowed.includes(origin)) return true;

    throw new ForbiddenException('Requests from this site are not allowed');
  }
}
