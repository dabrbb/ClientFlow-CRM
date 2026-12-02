import { BadRequestException } from '@nestjs/common';
import { NonEmptyBodyPipe } from './non-empty-body.pipe';

describe('NonEmptyBodyPipe', () => {
  const pipe = new NonEmptyBodyPipe();

  it('returns a body that has a field', () => {
    const body = { name: 'Acme' };

    expect(pipe.transform(body)).toBe(body);
  });

  it('accepts a field whose value is null: it means "clear the value"', () => {
    const body = { phone: null };

    expect(pipe.transform(body)).toBe(body);
  });

  it('accepts a falsy but defined value', () => {
    expect(() => pipe.transform({ value: 0 })).not.toThrow();
    expect(() => pipe.transform({ description: '' })).not.toThrow();
  });

  it.each<[string, unknown]>([
    ['an empty object', {}],
    ['an object with only undefined fields', { name: undefined }],
    ['an empty array', []],
    ['an array of objects', [{ name: 'Acme' }]],
    ['null', null],
    ['undefined', undefined],
    ['a string', 'text'],
  ])('rejects %s with a 400', (_name, value) => {
    expect(() => pipe.transform(value)).toThrow(BadRequestException);
  });
});
