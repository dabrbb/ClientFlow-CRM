import { ensureAdmin, SeedPrisma } from 'src/seed/seed-admin';
import { parseSeedConfig, SeedConfig, SeedConfigError, SeedEnv } from 'src/seed/seed-config';
import { seedDemo, SeedDemoPrisma, SeedDemoResult } from 'src/seed/seed-demo';
import {
  collectSecrets,
  describeDatabaseTarget,
  errorMessage,
  redactSecrets,
} from 'src/seed/seed-logging';

export interface SeedConnection {
  prisma: SeedPrisma & SeedDemoPrisma;
  // Must release everything it opened (Prisma client and pg pool).
  close(): Promise<void>;
}

export interface SeedLog {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface SeedDeps {
  connect(databaseUrl: string): SeedConnection;
  log: SeedLog;
}

const DATABASE_URL_PATTERN = /^postgres(ql)?:\/\//;

function logDemoResult(log: SeedLog, demo: SeedDemoResult): void {
  if (demo.managerCount === 0) {
    log.warn(
      'Demo data: no MANAGER users found. The clients that would be managed stay without a ' +
        'manager (the pool) and the tasks with a deal are left out. Register managers first ' +
        'for the full demo; clients that already exist are not changed by a rerun.',
    );
  } else {
    log.info(`Demo data: ${demo.managerCount} manager(s) used`);
  }

  log.info(
    `Demo clients: ${demo.clientsCreated} created, ${demo.clientsSkipped} already present ` +
      '(each skipped with all its deals, tasks and notes)',
  );
  log.info(
    `Demo records created: ${demo.created.deals} deals, ${demo.created.dealTasks} deal tasks, ` +
      `${demo.created.notes} notes, ${demo.created.managerLinks} manager links`,
  );
  log.info(
    `Demo personal tasks: ${demo.personalTasksCreated} created, ` +
      `${demo.personalTasksSkipped} already present`,
  );
}

// Returns the process exit code: 0 when the seed finished (admin created or already there),
// 1 when it refused to run or failed. The order matters: configuration and production rules
// are checked first, so a refused run never opens a database connection.
export async function runSeed(env: SeedEnv, deps: SeedDeps): Promise<number> {
  const { log } = deps;

  let config: SeedConfig;
  try {
    config = parseSeedConfig(env);
  } catch (error) {
    if (error instanceof SeedConfigError) {
      log.error(error.message);

      return 1;
    }
    throw error;
  }

  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl || !DATABASE_URL_PATTERN.test(databaseUrl)) {
    // The value itself is not printed: it may hold a password.
    log.error('DATABASE_URL is missing or does not start with postgresql:// or postgres://');

    return 1;
  }

  const secrets = collectSecrets(env);
  let connection: SeedConnection | undefined;
  let exitCode = 0;

  try {
    connection = deps.connect(databaseUrl);

    log.info(`Database: ${describeDatabaseTarget(databaseUrl)}`);

    const result = await ensureAdmin(connection.prisma, config.admin);

    if (result.status === 'created') {
      log.info(`Admin ${config.admin.email}: created`);
    } else {
      log.info(`Admin ${config.admin.email}: already exists (role ${result.role}), left unchanged`);
    }

    if (config.demo) {
      logDemoResult(
        log,
        await seedDemo(connection.prisma, {
          adminEmail: config.admin.email,
          nodeEnv: env.NODE_ENV,
        }),
      );
    }
  } catch (error) {
    log.error(`Seed failed: ${redactSecrets(errorMessage(error), secrets)}`);
    exitCode = 1;
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (error) {
        log.warn(
          `Closing the database connection failed: ${redactSecrets(errorMessage(error), secrets)}`,
        );
      }
    }
  }

  return exitCode;
}
