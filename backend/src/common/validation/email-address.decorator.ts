import { isEmail, ValidateBy } from 'class-validator';
import { hasLoneSurrogate } from './storable-text.decorator';

// Use it instead of @IsEmail(), which throws a URIError (a 500) for broken Unicode such as "\ud800". The
// rule and the message are otherwise the same.
export const IsEmailAddress = (): PropertyDecorator =>
  ValidateBy({
    name: 'isEmail',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && !hasLoneSurrogate(value) && isEmail(value),
      defaultMessage: (args) => `${args?.property} must be an email`,
    },
  });
