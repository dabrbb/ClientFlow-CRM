import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { ParseIdPipe } from './parse-id.pipe';

describe('ParseIdPipe', () => {
  const pipe = new ParseIdPipe();
  const metadata: ArgumentMetadata = { type: 'param', data: 'id' };

  it.each([
    ['1', 1],
    ['2147483647', 2147483647],
    // not real ids, but they fit the column: the lookup answers 404 as before
    ['0', 0],
    ['-1', -1],
    ['-2147483648', -2147483648],
  ])('passes %s', async (value, id) => {
    await expect(pipe.transform(value, metadata)).resolves.toBe(id);
  });

  it.each([
    '2147483648',
    '3000000000',
    '-2147483649',
    '9007199254740993',
    '1000000000000000000',
    '9'.repeat(400),
  ])('rejects %s, which does not fit the id column', async (value) => {
    await expect(pipe.transform(value, metadata)).rejects.toThrow(BadRequestException);
  });

  it('says what is wrong with a number that is too large', async () => {
    await expect(pipe.transform('2147483648', metadata)).rejects.toThrow(
      'Validation failed (id is out of range)',
    );
  });

  it.each(['abc', '', '1.5', '5abc', '1e3', ' 1'])(
    'still rejects %j like ParseIntPipe',
    async (value) => {
      await expect(pipe.transform(value, metadata)).rejects.toThrow(
        'Validation failed (numeric string is expected)',
      );
    },
  );
});
