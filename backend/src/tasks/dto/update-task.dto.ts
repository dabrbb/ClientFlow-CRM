import { ApiPropertyOptional } from '@nestjs/swagger';
import { TaskStatus } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  Max,
  ValidateIf,
} from 'class-validator';
import { INT4_MAX } from 'src/common/validation/int4';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';
import { Trim } from 'src/common/validation/trim.decorator';
import { IsDueDate } from './due-date.decorator';

export class UpdateTaskDto {
  // title and status are required columns, so null is a 400 for them; description and dueDate
  // are nullable, so null (clear the value) stays allowed.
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

  @ApiPropertyOptional({ type: String, minLength: 2, maxLength: 1000, nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 1000)
  @IsStorableText()
  description?: string | null;

  @ApiPropertyOptional({
    enum: TaskStatus,
    enumName: 'TaskStatus',
    description: 'Required column: cannot be null',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'YYYY-MM-DD (UTC midnight) or an ISO 8601 date-time ending with Z or an offset such as ' +
      '+03:00. A date-time without a zone is rejected. null clears the due date.',
  })
  @IsDueDate()
  dueDate?: string | null;

  // ValidateIf instead of IsOptional: the assignee column is required, so null must be a 400.
  @ApiPropertyOptional({
    description:
      'Hands the task over. Same rules as on creation: with a deal, only a user assigned to ' +
      "the deal's client (400 otherwise); without a deal, a manager may name only themselves " +
      '(403 otherwise). Cannot be null.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @IsPositive()
  @Max(INT4_MAX)
  assigneeId?: number;
}
