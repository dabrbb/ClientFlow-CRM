import { isEmail } from 'class-validator';
import { normalizeEmail } from 'src/common/validation/normalize-email';

// Everything the seed decides from the environment lives here, as pure functions, so every
// rule (above all the production guard) is covered by unit tests and runs before any
// database connection is opened.

export class SeedConfigError extends Error {}

export interface SeedAdminConfig {
  email: string;
  password: string;
  name: string;
}

export interface SeedConfig {
  admin: SeedAdminConfig;
  // Demo data on top of the admin. Never allowed in production (see parseSeedConfig).
  demo: boolean;
}

export const DEFAULT_ADMIN_NAME = 'Administrator';

// bcrypt only reads the first 72 bytes of a password and silently ignores the rest.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 50;

// Only these two values are not production. An unset, empty or unknown NODE_ENV counts as
// production: the seed fails closed, which is stricter than the app (where unset means development).
const NON_PRODUCTION_ENVS: readonly string[] = ['development', 'test'];

export type SeedEnv = Record<string, string | undefined>;

export function isProductionEnv(nodeEnv: string | undefined): boolean {
  return !NON_PRODUCTION_ENVS.includes(nodeEnv ?? '');
}

// Strict on purpose: a typo such as SEED_DEMO=TRUE must not be silently read as "false",
// because that would skip the production check for demo data.
function parseFlag(env: SeedEnv, name: string): boolean {
  const value = env[name];

  if (value === undefined || value === '' || value === 'false') {
    return false;
  }
  if (value === 'true') {
    return true;
  }
  throw new SeedConfigError(`${name} must be "true" or "false" (got an unsupported value)`);
}

export function parseSeedConfig(env: SeedEnv): SeedConfig {
  const production = isProductionEnv(env.NODE_ENV);
  const demo = parseFlag(env, 'SEED_DEMO');
  const allowProductionAdmin = parseFlag(env, 'SEED_ALLOW_PRODUCTION_ADMIN');

  if (production && demo) {
    throw new SeedConfigError(
      'SEED_DEMO=true is never allowed in production (NODE_ENV must be "development" or "test"; ' +
        'an unset NODE_ENV counts as production)',
    );
  }

  if (production && !allowProductionAdmin) {
    throw new SeedConfigError(
      'Seeding is disabled in production (NODE_ENV must be "development" or "test"; an unset ' +
        'NODE_ENV counts as production). To create only the first admin there, set ' +
        'SEED_ALLOW_PRODUCTION_ADMIN=true',
    );
  }

  const problems: string[] = [];

  // The same form the API stores and looks up, so an existing admin is found in any letter case.
  const email = normalizeEmail((env.SEED_ADMIN_EMAIL ?? '').trim());
  if (email === '') {
    problems.push('SEED_ADMIN_EMAIL is required');
  } else if (!isEmail(email)) {
    problems.push('SEED_ADMIN_EMAIL must be a valid email address');
  }

  // Not trimmed: spaces are part of a password.
  const password = env.SEED_ADMIN_PASSWORD ?? '';
  if (password === '') {
    problems.push('SEED_ADMIN_PASSWORD is required');
  } else if (password.trim() === '') {
    problems.push('SEED_ADMIN_PASSWORD must not be blank');
  } else if (password.length < PASSWORD_MIN_LENGTH) {
    problems.push(`SEED_ADMIN_PASSWORD must be at least ${PASSWORD_MIN_LENGTH} characters`);
  } else if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    problems.push(`SEED_ADMIN_PASSWORD must be at most ${PASSWORD_MAX_BYTES} bytes (bcrypt limit)`);
  }

  const name = (env.SEED_ADMIN_NAME ?? '').trim() || DEFAULT_ADMIN_NAME;
  if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
    problems.push(`SEED_ADMIN_NAME must be ${NAME_MIN_LENGTH}-${NAME_MAX_LENGTH} characters`);
  }

  // The messages above never contain the values they judge, so the password cannot leak here.
  if (problems.length > 0) {
    throw new SeedConfigError(`Invalid seed configuration:\n- ${problems.join('\n- ')}`);
  }

  return { admin: { email, password, name }, demo };
}
