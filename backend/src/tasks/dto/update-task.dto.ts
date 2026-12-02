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
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 100)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(2, 1000)
  description?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  // ValidateIf instead of IsOptional: the assignee column is required, so null must be a 400.
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @IsPositive()
  assigneeId?: number;
}
