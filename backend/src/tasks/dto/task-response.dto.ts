import { ApiProperty } from '@nestjs/swagger';
import { DealStage, Role, TaskStatus } from '@prisma/client';

import { TaskWithRelations } from '../tasks.repository';

// Documentation-only shapes of the two relations below.
export class TaskAssigneeDto {
  @ApiProperty({ example: 2 })
  id!: number;

  @ApiProperty({ example: 'Anna Petrova' })
  name!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;
}

export class TaskDealDto {
  @ApiProperty({ example: 8 })
  id!: number;

  @ApiProperty({ example: 'Website redesign' })
  title!: string;

  @ApiProperty({ enum: DealStage, enumName: 'DealStage' })
  stage!: DealStage;

  @ApiProperty({ type: Number, nullable: true })
  value!: number | null;
}

export class TaskResponseDto {
  @ApiProperty({ example: 9 })
  id: number;

  @ApiProperty({ example: 'Call the client' })
  title: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ enum: TaskStatus, enumName: 'TaskStatus' })
  status: TaskStatus;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  dueDate: Date | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ format: 'date-time' })
  updatedAt: Date;

  @ApiProperty({ type: TaskAssigneeDto })
  assignee: {
    id: number;
    name: string;
    email: string;
    role: Role;
  };

  @ApiProperty({ type: TaskDealDto, nullable: true })
  deal: {
    id: number;
    title: string;
    stage: DealStage;
    value: number | null;
  } | null;

  constructor(task: TaskWithRelations) {
    this.id = task.id;
    this.title = task.title;
    this.description = task.description;
    this.status = task.status;
    this.dueDate = task.dueDate;
    this.createdAt = task.createdAt;
    this.updatedAt = task.updatedAt;

    this.assignee = task.assignee;

    this.deal = task.deal;
  }
}
