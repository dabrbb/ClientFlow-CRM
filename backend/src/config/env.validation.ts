import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  validateSync,
} from 'class-validator';
import { findCorsOriginProblem } from 'src/config/cors';

enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

// A unit is required: jsonwebtoken parses expiresIn with "ms", which treats a
// bare numeric string as milliseconds, so "3600" would mean 3.6 seconds.
const DURATION_REGEX = /^\d+(ms|s|m|h|d|w|y)$/;

@ValidatorConstraint({ name: 'corsOrigins' })
class CorsOriginsConstraint implements ValidatorConstraintInterface {
  // Unset and blank are valid: they mean CORS stays off.
  validate(value: unknown): boolean {
    if (value === undefined) return true;
    if (typeof value !== 'string') return false;
    return value.trim() === '' || findCorsOriginProblem(value) === undefined;
  }

  defaultMessage(args: ValidationArguments): string {
    const problem = typeof args.value === 'string' ? findCorsOriginProblem(args.value) : undefined;
    return problem ?? 'CORS_ORIGIN must be a string';
  }
}

// The templates (.env.example) are public, so anyone could sign tokens with a secret copied from them.
const PLACEHOLDER_SECRET = /^\s*change-me/i;

// The messages below must never contain the value: they are printed at startup.
@ValidatorConstraint({ name: 'notPlaceholderSecret' })
class NotPlaceholderSecretConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value !== 'string' || !PLACEHOLDER_SECRET.test(value);
  }

  defaultMessage(args: ValidationArguments): string {
    return `${args.property} still has the placeholder from .env.example; set a long random string`;
  }
}

// With one secret for both, a refresh token would be accepted as an access token.
@ValidatorConstraint({ name: 'differsFromAccessSecret' })
class DiffersFromAccessSecretConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    // A missing or empty secret is reported by the other rules.
    return !value || value !== (args.object as EnvironmentVariables).JWT_ACCESS_SECRET;
  }

  defaultMessage(): string {
    return 'JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET';
  }
}

export class EnvironmentVariables {
  @IsString()
  @Matches(/^postgres(ql)?:\/\//, {
    message: 'DATABASE_URL must start with postgresql:// or postgres://',
  })
  DATABASE_URL!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT?: number;

  @IsOptional()
  @IsEnum(NodeEnv)
  NODE_ENV?: NodeEnv;

  @IsString()
  @IsNotEmpty()
  @MinLength(16)
  @Validate(NotPlaceholderSecretConstraint)
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(16)
  @Validate(NotPlaceholderSecretConstraint)
  @Validate(DiffersFromAccessSecretConstraint)
  JWT_REFRESH_SECRET!: string;

  @Matches(DURATION_REGEX, {
    message: 'JWT_ACCESS_EXPIRES must look like 15m, 1h or 7d',
  })
  JWT_ACCESS_EXPIRES!: string;

  @Matches(DURATION_REGEX, {
    message: 'JWT_REFRESH_EXPIRES must look like 15m, 1h or 7d',
  })
  JWT_REFRESH_EXPIRES!: string;

  // See setupTrustProxy.
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  TRUST_PROXY_HOPS?: number;

  // See RefreshCookie. Kept as text: the implicit conversion would turn 'false' into true.
  @IsOptional()
  @IsIn(['true', 'false'])
  REFRESH_COOKIE_SECURE?: string;

  @Validate(CorsOriginsConstraint)
  CORS_ORIGIN?: string;
}

export function validate(config: Record<string, unknown>): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    // Env values are always strings; implicit conversion uses the declared TS
    // type to turn PORT into a number before @IsInt() runs.
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig);

  if (errors.length > 0) {
    const details = errors
      .map((error) => `- ${error.property}: ${Object.values(error.constraints ?? {}).join('; ')}`)
      .join('\n');

    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return validatedConfig;
}
