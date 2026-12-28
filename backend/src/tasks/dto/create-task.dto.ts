import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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

export class CreateTaskDto {
  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Call the client' })
  @Trim()
  @IsString()
  @Length(2, 100)
  @IsStorableText()
  title!: string;

  @ApiPropertyOptional({ minLength: 2, maxLength: 1000 })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 1000)
  @IsStorableText()
  description?: string;

  // status and dealId may be left out, but an explicit null is rejected; IsOptional would let it
  // through to the database.
  @ApiPropertyOptional({ enum: TaskStatus, enumName: 'TaskStatus', default: TaskStatus.TODO })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    description:
      'YYYY-MM-DD (UTC midnight) or an ISO 8601 date-time ending with Z or an offset such as ' +
      '+03:00. A date-time without a zone is rejected.',
    example: '2026-12-01T10:00:00Z',
  })
  @IsDueDate()
  dueDate?: string;

  @ApiProperty({
    description:
      "Who does the task. With a deal: only a user assigned to the deal's client (400 otherwise). " +
      'Without a deal: a manager may name only themselves (403 otherwise); an admin may name anyone.',
    example: 2,
  })
  @IsInt()
  @IsPositive()
  @Max(INT4_MAX)
  assigneeId!: number;

  @ApiPropertyOptional({
    description:
      "Deal the task belongs to. A task with a deal is visible to everyone assigned to the deal's " +
      'client; a task without a deal only to its assignee and admins. Leave the field out for a ' +
      'task without a deal: null is rejected.',
    example: 8,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @IsPositive()
  @Max(INT4_MAX)
  dealId?: number;
}
