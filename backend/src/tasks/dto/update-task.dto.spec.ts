import { ValidationPipe } from '@nestjs/common';
import { UpdateTaskDto } from './update-task.dto';

// Same options as the global pipe in main.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });

const parse = async (body: Record<string, unknown>): Promise<unknown> =>
  pipe.transform(body, { type: 'body', metatype: UpdateTaskDto });

const rejectedFor = { response: { statusCode: 400 } };

describe('UpdateTaskDto', () => {
  it('accepts an empty object (the NonEmptyBodyPipe rejects it, not the DTO)', async () => {
    await expect(parse({})).resolves.toBeInstanceOf(UpdateTaskDto);
  });

  it.each(['title', 'status', 'assigneeId'])(
    'rejects null for the required field %s',
    async (field) => {
      await expect(parse({ [field]: null })).rejects.toMatchObject(rejectedFor);
    },
  );

  it.each(['description', 'dueDate'])('accepts null for the nullable field %s', async (field) => {
    await expect(parse({ [field]: null })).resolves.toHaveProperty(field, null);
  });

  it('still validates the values that are sent', async () => {
    await expect(parse({ title: 'A' })).rejects.toMatchObject(rejectedFor);
    await expect(parse({ status: 'BOGUS' })).rejects.toMatchObject(rejectedFor);
    await expect(parse({ dueDate: 'tomorrow' })).rejects.toMatchObject(rejectedFor);
    await expect(parse({ assigneeId: 0 })).rejects.toMatchObject(rejectedFor);
    await expect(parse({ dealId: 3 })).rejects.toMatchObject(rejectedFor);
  });

  it('accepts valid values', async () => {
    await expect(
      parse({ title: 'Call', status: 'DONE', dueDate: '2026-12-01T10:00:00Z', assigneeId: 2 }),
    ).resolves.toMatchObject({ title: 'Call', status: 'DONE', assigneeId: 2 });
  });
});
