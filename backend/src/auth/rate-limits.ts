import type { ExecutionContext } from '@nestjs/common';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import type { Request } from 'express';
import { normalizeEmail } from 'src/common/validation/normalize-email';

const MINUTE = 60_000;

// Every request counts, successful ones included, and one that is over the limit closes the route
// for another `ttl`.
//
// The limit per email is the one that stops password guessing. The one per address is a wide net
// against trying many emails: people behind one router or proxy share an address.
export const LOGIN_PER_EMAIL = { limit: 10, ttl: 5 * MINUTE };
export const LOGIN_PER_IP = { limit: 100, ttl: 5 * MINUTE };
export const REGISTER_PER_IP = { limit: 20, ttl: 60 * MINUTE };

// Guards run before the ValidationPipe, so the body is still whatever the client sent.
function emailOf(req: Request): string | undefined {
  const { email } = (req.body ?? {}) as { email?: unknown };
  return typeof email === 'string' ? normalizeEmail(email) : undefined;
}

// The limits of sign-in; a route with other ones overrides them with @Throttle. The counters live in
// memory: they start again with the process and are not shared between several of them.
export const RATE_LIMITS: ThrottlerModuleOptions = {
  setHeaders: false,
  throttlers: [
    // First, so that a blocked address cannot use up the attempts of other people's emails.
    { name: 'ip', ...LOGIN_PER_IP },
    {
      name: 'email',
      ...LOGIN_PER_EMAIL,
      // Without an email the request is a 400 anyway.
      skipIf: (context: ExecutionContext) =>
        emailOf(context.switchToHttp().getRequest<Request>()) === undefined,
      getTracker: (req) => emailOf(req as Request) ?? '',
    },
  ],
};
