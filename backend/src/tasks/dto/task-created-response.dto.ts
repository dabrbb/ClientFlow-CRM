import { Task, TaskStatus } from '@prisma/client';

// What POST /tasks returns: the bare task row, without the `assignee` and `deal` relations that
// TaskResponseDto carries. Mapped field by field, in the column order of schema.prisma.
export class TaskCreatedResponseDto {
  readonly id: number;
  readonly title: string;
  readonly description: string | null;
  readonly status: TaskStatus;
  readonly dueDate: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly assigneeId: number;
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
