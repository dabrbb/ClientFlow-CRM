import { ValidationPipe } from '@nestjs/common';
import { CreateTaskDto } from './create-task.dto';

// Same options as the global pipe in main.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });

const parse = async (body: Record<string, unknown>): Promise<unknown> =>
  pipe.transform(
    { title: 'Call', assigneeId: 2, ...body },
    { type: 'body', metatype: CreateTaskDto },
  );

const rejectedFor = { response: { statusCode: 400 } };

describe('CreateTaskDto status and dealId', () => {
  it.each(['status', 'dealId'])('rejects null for %s', async (field) => {
    await expect(parse({ [field]: null })).rejects.toMatchObject(rejectedFor);
  });

  it.each(['status', 'dealId'])('%s may be left out', async (field) => {
    await expect(parse({})).resolves.toHaveProperty(field, undefined);
  });

  it('accepts valid values', async () => {
    await expect(parse({ status: 'DONE', dealId: 8 })).resolves.toMatchObject({
      status: 'DONE',
      dealId: 8,
    });
  });
});

// The full list of formats is in due-date.decorator.spec.ts; this proves the rule is applied here.
describe('CreateTaskDto dueDate', () => {
  it.each(['2028-02-29', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00-05:00', null])(
    'accepts %s',
    async (dueDate) => {
      await expect(parse({ dueDate })).resolves.toHaveProperty('dueDate', dueDate);
    },
  );

  it('is optional', async () => {
    await expect(parse({})).resolves.toHaveProperty('dueDate', undefined);
  });

  it.each(['2026-02-30', '2026-W05', '2026-001', '2026-01', '2026-12-01T10:00'])(
    'rejects %s',
    async (dueDate) => {
      await expect(parse({ dueDate })).rejects.toMatchObject(rejectedFor);
    },
  );
});
