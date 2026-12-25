import { ValidateBy, ValidationOptions } from 'class-validator';

// PostgreSQL text cannot hold the NUL character (U+0000): the query fails, which would be a 500.
// The text is refused, not cleaned, so nothing is stored that the caller did not send. A value that
// is not a string is left to @IsString, so it does not get a second, misleading message.
export const NoNullCharacter = (options?: ValidationOptions): PropertyDecorator =>
  ValidateBy(
    {
      name: 'noNullCharacter',
      validator: {
        validate: (value: unknown) => typeof value !== 'string' || !value.includes('\0'),
        defaultMessage: (args) => `${args?.property} must not contain the NUL character`,
      },
    },
    options,
  );
