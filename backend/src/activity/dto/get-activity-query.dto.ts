import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, Matches, Max, Min } from 'class-validator';
import { DATE_OR_INSTANT } from 'src/common/validation/date-or-instant';
import { INT4_MAX } from 'src/common/validation/int4';
import { IsUntilYear9999 } from 'src/common/validation/until-year-9999.decorator';
import { ACTIVITY_ACTIONS, ACTIVITY_ENTITIES } from '../activity-actions';
import type { ActivityAction, ActivityEntity } from '../activity-actions';

const DATE_MESSAGE =
  'must be YYYY-MM-DD or an ISO 8601 date-time ending with Z or an offset like +03:00';

const DATE_DOC =
  'YYYY-MM-DD (UTC midnight) or an ISO 8601 date-time ending with Z or an offset such as ' +
  '+03:00 (encode the plus sign as %2B in a URL).';

export class GetActivityQueryDto {
  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: INT4_MAX, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(INT4_MAX)
  page: number = 1;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @ApiPropertyOptional({ enum: ACTIVITY_ENTITIES })
  @IsOptional()
  @IsIn(ACTIVITY_ENTITIES)
  entity?: ActivityEntity;

  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    maximum: INT4_MAX,
    description: 'Id of the changed record',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(INT4_MAX)
  entityId?: number;

  @ApiPropertyOptional({ enum: ACTIVITY_ACTIONS })
  @IsOptional()
  @IsIn(ACTIVITY_ACTIONS)
  action?: ActivityAction;

  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    maximum: INT4_MAX,
    description: 'Id of the user who made the change',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(INT4_MAX)
  userId?: number;

  // Inclusive: createdAt >= createdAfter.
  @ApiPropertyOptional({ description: `Inclusive (createdAt >= value). ${DATE_DOC}` })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(DATE_OR_INSTANT, { message: `createdAfter ${DATE_MESSAGE}` })
  @IsUntilYear9999()
  createdAfter?: string;

  // Exclusive: createdAt < createdBefore.
  @ApiPropertyOptional({
    description: `Exclusive (createdAt < value); works alone. ${DATE_DOC}`,
  })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(DATE_OR_INSTANT, { message: `createdBefore ${DATE_MESSAGE}` })
  @IsUntilYear9999()
  createdBefore?: string;
}
