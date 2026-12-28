import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DealStage } from '@prisma/client';
import { IsEnum, IsInt, IsPositive, IsString, Length, Max, ValidateIf } from 'class-validator';
import { INT4_MAX } from 'src/common/validation/int4';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';
import { Trim } from 'src/common/validation/trim.decorator';
import { IsDealValue, MAX_DEAL_VALUE } from './deal-value.decorator';
import { IsExpectedCloseDate } from './expected-close-date.decorator';

export class CreateDealDto {
  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Website redesign' })
  @Trim()
  @IsString()
  @Length(2, 100)
  @IsStorableText()
  title!: string;

  @ApiPropertyOptional({
    type: Number,
    maximum: MAX_DEAL_VALUE,
    description: 'Positive, at most 2 decimals. Left out means no value.',
    example: 3500,
  })
  @IsDealValue()
  value?: number;

  // The field may be left out, but an explicit null is rejected; IsOptional would let it through.
  @ApiPropertyOptional({
    enum: DealStage,
    enumName: 'DealStage',
    default: DealStage.NEW,
    description: 'Any stage is allowed at creation. null is rejected.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(DealStage)
  stage?: DealStage;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Strictly YYYY-MM-DD (no time, no zone); a date in the past is allowed.',
    example: '2026-12-31',
  })
  @IsExpectedCloseDate()
  expectedCloseDate?: string | null;

  @ApiProperty({
    description:
      'The client of the deal. The caller must be assigned to it (an admin: any active client).',
    example: 5,
  })
  @IsInt()
  @IsPositive()
  @Max(INT4_MAX)
  clientId!: number;
}
