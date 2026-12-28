import { Transform } from 'class-transformer';

// Removes the spaces around a text before the validators of the DTO run, so a value of spaces alone
// fails the length check and "  Acme " is stored as "Acme". A value that is not a string is left for
// the validators to reject. Not for passwords, nor for emails, where spaces around are an error.
export const Trim = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));
