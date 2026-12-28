import { applyDecorators } from '@nestjs/common';
import { IsISO8601, IsOptional, Matches } from 'class-validator';
import { DATE_OR_INSTANT } from 'src/common/validation/date-or-instant';
import { IsUntilYear9999 } from 'src/common/validation/until-year-9999.decorator';

// The same rule as createdAfter, or null. The strict ISO check rejects days that do not exist
// (Date would roll 2026-02-30 over to March 2); the pattern rejects the other ISO 8601 forms and a
// date-time without a zone, so the stored moment never depends on the server time zone.
export const IsDueDate = () =>
  applyDecorators(
    IsOptional(),
    IsISO8601(
      { strict: true, strictSeparator: true },
      { message: 'dueDate must be a real calendar date or date-time' },
    ),
    Matches(DATE_OR_INSTANT, {
      message:
        'dueDate must be YYYY-MM-DD or an ISO 8601 date-time ending with Z or an offset like +03:00',
    }),
    IsUntilYear9999(),
  );
