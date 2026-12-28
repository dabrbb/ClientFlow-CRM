import { ApiPropertyOptional } from '@nestjs/swagger';
import { ClientStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { DATE_OR_INSTANT } from 'src/common/validation/date-or-instant';
import { INT4_MAX } from 'src/common/validation/int4';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';
import { IsUntilYear9999 } from 'src/common/validation/until-year-9999.decorator';

export class GetClientsQueryDto {
  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: INT4_MAX, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(INT4_MAX)
  page: number = 1;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @ApiPropertyOptional({ description: 'Text to look for in the client fields' })
  @IsOptional()
  @IsString()
  @IsStorableText()
  search?: string;

  @ApiPropertyOptional({ enum: ClientStatus, enumName: 'ClientStatus' })
  @IsOptional()
  @IsEnum(ClientStatus)
  status?: ClientStatus;

  // Only clients this user is assigned to. It narrows what the caller may already see, it never
  // widens it: a manager asking for a colleague gets the clients they share.
  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    maximum: INT4_MAX,
    description:
      'Only clients this user is assigned to. It only narrows what the caller may see: a ' +
      'manager asking for a colleague gets the clients they share, an unknown id gives an empty list.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(INT4_MAX)
  managerId?: number;

  @ApiPropertyOptional({
    description:
      'Inclusive (createdAt >= value). YYYY-MM-DD (UTC midnight) or an ISO 8601 date-time ' +
      'ending with Z or an offset such as +03:00 (encode the plus sign as %2B in a URL). ' +
      'A date-time without a zone is rejected.',
    example: '2026-01-31T10:00:00Z',
  })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(DATE_OR_INSTANT, {
    message:
      'createdAfter must be YYYY-MM-DD or an ISO 8601 date-time ending with Z or an offset like +03:00',
  })
  @IsUntilYear9999()
  createdAfter?: string;

  @ApiPropertyOptional({ enum: ['name', 'createdAt'], default: 'createdAt' })
  @IsOptional()
  @IsIn(['name', 'createdAt'])
  sort: 'name' | 'createdAt' = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}
