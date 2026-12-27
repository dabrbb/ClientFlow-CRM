import { applyDecorators } from '@nestjs/common';
import { IsOptional, IsPositive, Max, ValidateBy } from 'class-validator';

// Up to this amount every value with 2 decimals is exact in a double (its cents are a safe integer).
// It also keeps the dashboard sums finite. The frontend form uses the same limit.
export const MAX_DEAL_VALUE = 9_999_999_999_999.99;

// Replaces @IsNumber({ maxDecimalPlaces: 2 }), which throws a TypeError (a 500) for numbers printed
// without a decimal point, such as 1e-7. The message is the same as that decorator's.
const HasAtMostTwoDecimals = (): PropertyDecorator =>
  ValidateBy({
    name: 'hasAtMostTwoDecimals',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'number' && Number.isFinite(value) && Number(value.toFixed(2)) === value,
      defaultMessage: (args) =>
        `${args?.property} must be a number conforming to the specified constraints`,
    },
  });

// The amount of a deal: positive, at most 2 decimals, not above MAX_DEAL_VALUE; null or absent is
// allowed.
export const IsDealValue = () =>
  applyDecorators(IsOptional(), HasAtMostTwoDecimals(), IsPositive(), Max(MAX_DEAL_VALUE));
