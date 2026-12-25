import { ApiPropertyOptional } from '@nestjs/swagger';
import { DealStage } from '@prisma/client';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { NoNullCharacter } from 'src/common/validation/no-null-character.decorator';
import { IsExpectedCloseDate } from './expected-close-date.decorator';

export class UpdateDealDto {
  // The title column is required, so null is a 400 (IsOptional would let it through).
  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 100,
    description: 'Required column: cannot be null',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 100)
  @NoNullCharacter()
  title?: string;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Positive, at most 2 decimals. null clears the value.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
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
