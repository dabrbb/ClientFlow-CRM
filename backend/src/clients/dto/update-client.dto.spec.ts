import { ValidationPipe } from '@nestjs/common';
import { ClientStatus } from '@prisma/client';
import { UpdateClientDto } from './update-client.dto';

// Same options as the global pipe in main.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });

const parse = async (body: Record<string, unknown>): Promise<unknown> =>
  pipe.transform(body, { type: 'body', metatype: UpdateClientDto });

const rejectedFor = { response: { statusCode: 400 } };

describe('UpdateClientDto', () => {
  it('accepts each field on its own', async () => {
    await expect(parse({ name: 'Acme' })).resolves.toMatchObject({ name: 'Acme' });
    await expect(parse({ email: 'a@b.co' })).resolves.toMatchObject({ email: 'a@b.co' });
    await expect(parse({ phone: '+34 600 000' })).resolves.toMatchObject({ phone: '+34 600 000' });
  });

  it('accepts an empty object (the NonEmptyBodyPipe rejects it, not the DTO)', async () => {
    await expect(parse({})).resolves.toBeInstanceOf(UpdateClientDto);
  });

  it('rejects null for name: the column is required', async () => {
    await expect(parse({ name: null })).rejects.toMatchObject(rejectedFor);
  });

  it.each<unknown>(['', 'A', 5, true, [], {}])('rejects name %j', async (name) => {
    await expect(parse({ name })).rejects.toMatchObject(rejectedFor);
  });

  it('accepts null for email and phone: they are nullable columns, null clears them', async () => {
    await expect(parse({ email: null })).resolves.toHaveProperty('email', null);
    await expect(parse({ phone: null })).resolves.toHaveProperty('phone', null);
  });

  it('still validates email and phone when they are not null', async () => {
    await expect(parse({ email: 'nope' })).rejects.toMatchObject(rejectedFor);
    await expect(parse({ phone: '1' })).rejects.toMatchObject(rejectedFor);
  });

  it.each(Object.values(ClientStatus))('accepts the status %s', async (status) => {
    await expect(parse({ status })).resolves.toEqual({ status });
  });

  it('leaves the status out when it is not sent', async () => {
    await expect(parse({ name: 'Acme' })).resolves.toHaveProperty('status', undefined);
  });

  it.each<unknown>([null, '', 'active', 'WON', 'DONE', 1, true, [], ['ACTIVE'], {}])(
    'rejects the status %j',
    async (status) => {
      await expect(parse({ status })).rejects.toMatchObject(rejectedFor);
      await expect(parse({ name: 'Acme', status })).rejects.toMatchObject(rejectedFor);
    },
  );

  it('rejects unknown fields', async () => {
    await expect(parse({ name: 'Acme', userId: 3 })).rejects.toMatchObject(rejectedFor);
    await expect(parse({ deletedAt: null })).rejects.toMatchObject(rejectedFor);
  });
});
