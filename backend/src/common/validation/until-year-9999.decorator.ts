import { ValidateBy } from 'class-validator';

// The offset can move a valid date-time into the year 10000 in UTC (9999-12-31T23:59:00-01:00). The
// database driver cannot write such a year and the query fails, which would be a 500. Text that is
// not a date is left to the other rules.
export const IsUntilYear9999 = (): PropertyDecorator =>
  ValidateBy({
    name: 'isUntilYear9999',
    validator: {
      validate: (value: unknown) =>
        typeof value !== 'string' || !(new Date(value).getUTCFullYear() > 9999),
      defaultMessage: (args) => `${args?.property} must not be later than the year 9999 in UTC`,
    },
  });
