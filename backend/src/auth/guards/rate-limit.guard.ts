import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';
import type { Response } from 'express';

// The limits are in auth/rate-limits.ts. The library names the header after the limit
// (Retry-After-email); clients know only the standard name.
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected throwThrottlingException(
    context: ExecutionContext,
    { timeToBlockExpire: seconds }: ThrottlerLimitDetail,
  ): Promise<void> {
    context.switchToHttp().getResponse<Response>().setHeader('Retry-After', seconds);

    const minutes = Math.ceil(seconds / 60);
    throw new HttpException(
      `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
