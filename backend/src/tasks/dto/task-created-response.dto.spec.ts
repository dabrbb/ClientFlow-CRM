import { Prisma, Task, TaskStatus } from '@prisma/client';
import { TaskCreatedResponseDto } from './task-created-response.dto';

const aTask: Task = {
  id: 9,
  title: 'Call back',
  description: null,
  status: TaskStatus.TODO,
  dueDate: new Date('2026-12-01T10:00:00.000Z'),
  createdAt: new Date('2026-01-02T03:04:05.000Z'),
  updatedAt: new Date('2026-01-03T03:04:05.000Z'),
  assigneeId: 2,
  dealId: null,
};

describe('TaskCreatedResponseDto', () => {
  it('serializes to exactly the JSON of the raw Task row, key order included', () => {
    expect(JSON.stringify(new TaskCreatedResponseDto(aTask))).toBe(JSON.stringify(aTask));
  });

  it('keeps a deal id and null columns', () => {
    const task: Task = { ...aTask, dealId: 4, dueDate: null, description: 'text' };

    expect(JSON.parse(JSON.stringify(new TaskCreatedResponseDto(task)))).toEqual(
      JSON.parse(JSON.stringify(task)),
    );
  });

  it('exposes every column of the table and nothing else', () => {
    expect(Object.keys(new TaskCreatedResponseDto(aTask))).toEqual(
      Object.values(Prisma.TaskScalarFieldEnum),
    );
  });

  it('has no relations: those belong to TaskResponseDto', () => {
    const dto = new TaskCreatedResponseDto({ ...aTask, assignee: {}, deal: {} } as Task);

    expect(dto).not.toHaveProperty('assignee');
    expect(dto).not.toHaveProperty('deal');
  });
});
