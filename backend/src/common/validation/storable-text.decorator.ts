import { ValidateBy, ValidationOptions } from 'class-validator';

// Half of a surrogate pair on its own, such as "\ud800" in JSON. A whole pair (an emoji) does not match.
const LONE_SURROGATE = /\p{Surrogate}/u;

export const hasLoneSurrogate = (text: string): boolean => LONE_SURROGATE.test(text);

// Text that PostgreSQL can hold. It takes neither the NUL character (U+0000) nor a lone surrogate,
// which has no UTF-8 form: the query fails, which would be a 500. The text is refused, not cleaned, so
// nothing is stored that the caller did not send. A value that is not a string is left to @IsString, so
// it does not get a second, misleading message.
export const IsStorableText = (options?: ValidationOptions): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isStorableText',
      validator: {
        validate: (value: unknown) =>
          typeof value !== 'string' || (!value.includes('\0') && !hasLoneSurrogate(value)),
        defaultMessage: (args) =>
          typeof args?.value === 'string' && args.value.includes('\0')
            ? `${args.property} must not contain the NUL character`
            : `${args?.property} must not contain broken Unicode characters`,
      },
    },
    options,
  );
