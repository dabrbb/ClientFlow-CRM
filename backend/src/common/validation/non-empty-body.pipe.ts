import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// For PATCH routes: every field of an update DTO is optional, so `{}` would pass validation and
// change nothing except `updatedAt`. Runs after the global ValidationPipe, which has already
// dropped nothing (forbidNonWhitelisted rejects unknown keys), so an empty object here means
// the client sent no field at all.
@Injectable()
export class NonEmptyBodyPipe implements PipeTransform {
  transform(value: unknown): unknown {
    // An array is not a body either: ValidationPipe lets `[{...}]` through, and the service would
    // then read every field as undefined and update nothing.
    const defined =
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.values(value).filter((field) => field !== undefined)
        : [];

    if (defined.length === 0) {
      throw new BadRequestException('Request body must contain at least one field to update');
    }
    return value;
  }
}
