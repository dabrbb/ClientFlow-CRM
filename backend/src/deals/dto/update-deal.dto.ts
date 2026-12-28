import { ApiPropertyOptional } from '@nestjs/swagger';
import { DealStage } from '@prisma/client';
import { IsEnum, IsString, Length, ValidateIf } from 'class-validator';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';
import { Trim } from 'src/common/validation/trim.decorator';
import { IsDealValue, MAX_DEAL_VALUE } from './deal-value.decorator';
import { IsExpectedCloseDate } from './expected-close-date.decorator';

export class UpdateDealDto {
  // The title column is required, so null is a 400 (IsOptional would let it through).
  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 100,
    description: 'Required column: cannot be null',
  })
  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @Length(2, 100)
  @IsStorableText()
  title?: string;

  @ApiPropertyOptional({
    type: Number,
    maximum: MAX_DEAL_VALUE,
    nullable: true,
    description: 'Positive, at most 2 decimals. null clears the value.',
  })
  @IsDealValue()
  value?: number;

  // The field may be left out, but an explicit null is rejected; IsOptional would let it through.
  @ApiPropertyOptional({
    enum: DealStage,
    enumName: 'DealStage',
    description:
      'WON and LOST are final: a deal in either cannot move to another stage (409). From NEW, ' +
      'QUALIFICATION and NEGOTIATION any stage is allowed. Moving to the same stage is allowed. ' +
      'null is rejected.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(DealStage)
  stage?: DealStage;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Strictly YYYY-MM-DD. null clears the date; leaving it out keeps it.',
    example: '2026-12-31',
  })
  @IsExpectedCloseDate()
  expectedCloseDate?: string | null;
}
