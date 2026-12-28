import { testDatabaseUrl } from './test-database';

// Runs before each test file is loaded, because AppModule validates the environment on import. Every
// variable is set, so backend/.env (which never overrides one that is set) has no say in the tests.
Object.assign(process.env, {
  DATABASE_URL: testDatabaseUrl(),
  NODE_ENV: 'test',
  JWT_ACCESS_SECRET: 'e2e-access-secret-0123456789',
  JWT_REFRESH_SECRET: 'e2e-refresh-secret-0123456789',
  JWT_ACCESS_EXPIRES: '15m',
  JWT_REFRESH_EXPIRES: '7d',
  CORS_ORIGIN: '',
  TRUST_PROXY_HOPS: '0',
  REFRESH_COOKIE_SECURE: 'true',
});
