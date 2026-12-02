import { ApiProperty } from '@nestjs/swagger';
import { Task, TaskStatus } from '@prisma/client';

// What POST /tasks returns: the bare task row, without the `assignee` and `deal` relations that
// TaskResponseDto carries. Mapped field by field, in the column order of schema.prisma.
export class TaskCreatedResponseDto {
  @ApiProperty({ example: 9 })
  readonly id: number;

  @ApiProperty({ example: 'Call the client' })
  readonly title: string;

  @ApiProperty({ type: String, nullable: true })
  readonly description: string | null;

  @ApiProperty({ enum: TaskStatus, enumName: 'TaskStatus' })
  readonly status: TaskStatus;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  readonly dueDate: Date | null;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ format: 'date-time' })
  readonly updatedAt: Date;

  @ApiProperty({ example: 2 })
  readonly assigneeId: number;

  @ApiProperty({ type: Number, nullable: true })
  readonly dealId: number | null;

  constructor(task: Task) {
    this.id = task.id;
    this.title = task.title;
    this.description = task.description;
    this.status = task.status;
    this.dueDate = task.dueDate;
    this.createdAt = task.createdAt;
    this.updatedAt = task.updatedAt;
    this.assigneeId = task.assigneeId;
    this.dealId = task.dealId;
  }
}
