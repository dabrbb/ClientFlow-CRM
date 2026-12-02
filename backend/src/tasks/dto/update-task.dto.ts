import { ApiPropertyOptional } from '@nestjs/swagger';
import { TaskStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';

export class UpdateTaskDto {
  // title and status are required columns, so null is a 400 for them; description and dueDate
  // are nullable, so null (clear the value) stays allowed.
  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 100,
    description: 'Required column: cannot be null',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 100)
  title?: string;

  @ApiPropertyOptional({ type: String, minLength: 2, maxLength: 1000, nullable: true })
  @IsOptional()
  @IsString()
  @Length(2, 1000)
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
    description: 'null clears the due date',
  })
  @IsOptional()
  @IsDateString()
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
  assigneeId?: number;
}
