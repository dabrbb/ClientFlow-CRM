import { ValidationPipe } from '@nestjs/common';
import { CreateDealDto } from './create-deal.dto';
import { MAX_DEAL_VALUE } from './deal-value.decorator';
import { UpdateDealDto } from './update-deal.dto';

// Same options as the global pipe in main.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });

const NOT_AN_AMOUNT = 'value must be a number conforming to the specified constraints';
const NOT_POSITIVE = 'value must be a positive number';
const TOO_LARGE = `value must not be greater than ${MAX_DEAL_VALUE}`;

describe.each([
  { name: 'CreateDealDto', metatype: CreateDealDto, base: { title: 'Big deal', clientId: 3 } },
  { name: 'UpdateDealDto', metatype: UpdateDealDto, base: {} },
])('$name value', ({ metatype, base }) => {
  const parse = async (value: unknown): Promise<unknown> =>
    pipe.transform({ ...base, value }, { type: 'body', metatype });

  it.each([0.01, 0.07, 0.1, 0.29, 1, 1.1, 1.15, 3500, 1234567.89, MAX_DEAL_VALUE])(
    'accepts %d unchanged',
    async (value) => {
      await expect(parse(value)).resolves.toHaveProperty('value', value);
    },
  );

  it.each([null, undefined])('accepts %s', async (value) => {
    await expect(parse(value)).resolves.toHaveProperty('value', value);
  });

  // 1e-7 used to be a TypeError inside class-validator, so a 500.
  it.each([1e-7, 5e-324, 1.5e-7, 0.001, 1.005, 10.999])(
    'rejects %d: too many decimals',
    async (value) => {
      await expect(parse(value)).rejects.toMatchObject({
        response: { statusCode: 400, message: [NOT_AN_AMOUNT] },
      });
    },
  );

  // Large values used to reach the database and break the revenue on the dashboard.
  it.each([10_000_000_000_000, 1e21, 1e308, Number.MAX_VALUE])(
    'rejects %d: too large',
    async (value) => {
      await expect(parse(value)).rejects.toMatchObject({
        response: { statusCode: 400, message: [TOO_LARGE] },
      });
    },
  );

  it.each([0, -1, -0.01, -1e308])('rejects %d: not positive', async (value) => {
    await expect(parse(value)).rejects.toMatchObject({
      response: { statusCode: 400, message: [NOT_POSITIVE] },
    });
  });

  // JSON.parse turns 1e999 into Infinity.
  it.each<unknown>(['10', '', true, [], [5], {}, Infinity, NaN])('rejects %p', async (value) => {
    await expect(parse(value)).rejects.toMatchObject({ response: { statusCode: 400 } });
  });
});
