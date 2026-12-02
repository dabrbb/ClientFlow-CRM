import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Length,
} from 'class-validator';

export class CreateTaskDto {
  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Call the client' })
  @IsString()
  @Length(2, 100)
  title!: string;

  @ApiPropertyOptional({ minLength: 2, maxLength: 1000 })
  @IsOptional()
  @IsString()
  @Length(2, 1000)
  description?: string;

  @ApiPropertyOptional({ enum: TaskStatus, enumName: 'TaskStatus', default: TaskStatus.TODO })
  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @ApiPropertyOptional({ type: String, format: 'date-time', example: '2026-12-01T10:00:00Z' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiProperty({
    description:
      "Who does the task. With a deal: only a user assigned to the deal's client (400 otherwise). " +
      'Without a deal: a manager may name only themselves (403 otherwise); an admin may name anyone.',
    example: 2,
  })
  @IsInt()
  @IsPositive()
  assigneeId!: number;

  @ApiPropertyOptional({
    description:
      "Deal the task belongs to. A task with a deal is visible to everyone assigned to the deal's " +
      'client; a task without a deal only to its assignee and admins.',
    example: 8,
  })
  @IsOptional()
  @IsInt()
  @IsPositive()
  dealId?: number;
}
