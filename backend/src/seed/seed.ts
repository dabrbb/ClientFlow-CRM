import { Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { collectSecrets, errorMessage, redactSecrets } from 'src/seed/seed-logging';
import { runSeed, SeedConnection } from 'src/seed/seed-runner';

// Entry point: `node dist/seed/seed.js` (npm run seed). It is the only seed file with side
// effects; all decisions are in the files next to it, which have their own tests.
//
// It builds its own Prisma client instead of booting the Nest application, so it needs only
// DATABASE_URL (not the JWT settings) and touches nothing else of the app.

const logger = new Logger('Seed');

function connect(databaseUrl: string): SeedConnection {
  const pool = new Pool({ connectionString: databaseUrl });

  let prisma: PrismaClient;
  try {
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  } catch (error) {
    void pool.end();
    throw error;
  }

  return {
    prisma,
    async close() {
      try {
        await prisma.$disconnect();
      } finally {
        // An externally supplied pool is not ended by the adapter, so it is ended here; without
        // this the process would stay alive. The guard avoids ending it twice.
        if (!pool.ended && !pool.ending) {
          await pool.end();
        }
      }
    },
  };
}

runSeed(process.env, {
  connect,
  log: {
    info: (message) => logger.log(message),
    warn: (message) => logger.warn(message),
    error: (message) => logger.error(message),
  },
})
  .then((exitCode) => {
    // exitCode, not process.exit(): if a connection were left open the process would not end,
    // which is exactly the kind of leak the seed must not have.
    process.exitCode = exitCode;
  })
  .catch((error: unknown) => {
    logger.error(
      `Unexpected error: ${redactSecrets(errorMessage(error), collectSecrets(process.env))}`,
    );
    process.exitCode = 1;
  });
