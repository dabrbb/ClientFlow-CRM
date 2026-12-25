import { ValidationPipe } from '@nestjs/common';
import { IsDueDate } from './due-date.decorator';

class Probe {
  @IsDueDate()
  dueDate?: string | null;
}

// Same options as the global pipe in main.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });

const parse = async (body: Record<string, unknown>): Promise<Probe> =>
  (await pipe.transform(body, { type: 'body', metatype: Probe })) as Probe;

const rejectedFor = { response: { statusCode: 400 } };

describe('IsDueDate', () => {
  // The second value is the exact moment. Run the suite under several TZ values: it must not move.
  it.each([
    ['2026-11-02', '2026-11-02T00:00:00.000Z'],
    ['2028-02-29', '2028-02-29T00:00:00.000Z'],
    ['2026-12-31', '2026-12-31T00:00:00.000Z'],
    ['2026-11-02T10:00Z', '2026-11-02T10:00:00.000Z'],
    ['2026-11-02T10:00:00Z', '2026-11-02T10:00:00.000Z'],
    ['2026-11-02T10:00:00.123Z', '2026-11-02T10:00:00.123Z'],
    ['2028-02-29T23:59:59Z', '2028-02-29T23:59:59.000Z'],
    ['2026-11-02T10:00:00+00:00', '2026-11-02T10:00:00.000Z'],
    ['2026-11-02T10:00:00+03:00', '2026-11-02T07:00:00.000Z'],
    ['2026-11-02T10:00:00-05:30', '2026-11-02T15:30:00.000Z'],
    // the offset moves the moment to another UTC day
    ['2026-11-02T01:00:00+14:00', '2026-11-01T11:00:00.000Z'],
    ['2026-12-31T23:00:00-05:00', '2027-01-01T04:00:00.000Z'],
    // an hour that daylight saving time skips in New York: harmless, because the zone is explicit
    ['2026-03-08T02:30:00Z', '2026-03-08T02:30:00.000Z'],
  ])('accepts %s, unchanged, as the moment %s', async (value, moment) => {
    const { dueDate } = await parse({ dueDate: value });

    expect(dueDate).toBe(value);
    expect(new Date(dueDate as string).toISOString()).toBe(moment);
  });

  it('accepts a missing value', async () => {
    await expect(parse({})).resolves.toHaveProperty('dueDate', undefined);
  });

  it('accepts null', async () => {
    await expect(parse({ dueDate: null })).resolves.toHaveProperty('dueDate', null);
  });

  describe('rejects', () => {
    it.each([
      '2026-02-30',
      '2026-02-29',
      '2100-02-29',
      '2026-04-31',
      '2026-13-01',
      '2026-00-10',
      '2026-11-32',
      '0000-01-01',
      '2026-02-30T10:00:00Z',
      '2026-04-31T10:00:00+03:00',
      '2026-11-02T24:00:00Z',
      '2026-11-02T25:00:00Z',
      '2026-11-02T10:60:00Z',
      '2026-11-02T10:00:60Z',
    ])('the non-existent date or time %s', async (value) => {
      await expect(parse({ dueDate: value })).rejects.toMatchObject(rejectedFor);
    });

    it.each(['2026-11-02T10:00', '2026-11-02T10:00:00', '2026-11-02T10:00:00.123'])(
      'the date-time without a zone %s',
      async (value) => {
        await expect(parse({ dueDate: value })).rejects.toMatchObject(rejectedFor);
      },
    );

    it.each([
      '2026-11-02T10:00:00+24:00',
      '2026-11-02T10:00:00+99:99',
      '2026-11-02T10:00:00+03:60',
      '2026-11-02T10:00:00+3:00',
      '2026-11-02T10:00:00+03',
      '2026-11-02T10:00:00+0300',
      '2026-11-02T10:00:00++03:00',
      '2026-11-02T10:00:00z',
      '2026-11-02T10:00:00ZZ',
      '2026-11-02Z',
      '2026-11-02+03:00',
    ])('the invalid offset in %s', async (value) => {
      await expect(parse({ dueDate: value })).rejects.toMatchObject(rejectedFor);
    });

    it.each([
      '2026-W05',
      '2026-W05-1',
      '2026-001',
      '2026',
      '2026-01',
      '20261102',
      '2026-2-3',
      '2026/11/02',
      '2026-11-02 10:00:00Z',
      '2026-11-02t10:00:00Z',
      ' 2026-11-02',
      '2026-11-02 ',
      '2026-11-02\n',
      '',
      ' ',
      'tomorrow',
    ])('the text %j', async (value) => {
      await expect(parse({ dueDate: value })).rejects.toMatchObject(rejectedFor);
    });

    it.each<[string, unknown]>([
      ['a number', 20261102],
      ['zero', 0],
      ['a boolean', false],
      ['an array', ['2026-11-02']],
      ['an object', {}],
    ])('%s', async (_label, value) => {
      await expect(parse({ dueDate: value })).rejects.toMatchObject(rejectedFor);
    });
  });

  describe('error messages', () => {
    it('says the day is not real for a well-formed but impossible date', async () => {
      await expect(parse({ dueDate: '2026-02-30' })).rejects.toHaveProperty('response.message', [
        'dueDate must be a real calendar date or date-time',
      ]);
    });

    it('asks for a zone when only the zone is missing', async () => {
      await expect(parse({ dueDate: '2026-11-02T10:00' })).rejects.toHaveProperty(
        'response.message',
        [
          'dueDate must be YYYY-MM-DD or an ISO 8601 date-time ending with Z or an offset like +03:00',
        ],
      );
    });
  });
});
