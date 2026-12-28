import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/prisma/prisma.service';
import { isTestDatabaseName } from './test-database';

export interface E2eApp {
  app: INestApplication<App>;
  prisma: PrismaService;
  /** Empties every table, starts the ids from 1 again and forgets the counted sign-in attempts. */
  reset: () => Promise<void>;
  close: () => Promise<void>;
}

// The whole application with nothing replaced, on a free port, so parallel requests are real ones.
export async function startE2eApp(): Promise<E2eApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  // The same pipe as src/main.ts.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  await app.listen(0);

  const prisma = app.get(PrismaService);
  const attempts = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });

  // Asks the server itself, on the connection that will empty the tables: the last guard against
  // running on somebody's database.
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!isTestDatabaseName(name)) {
    await app.close();
    throw new Error(`Refusing to run: connected to "${name}", which is not a test database`);
  }

  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT quote_ident(tablename) AS name FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  const truncate = `TRUNCATE ${tables.map((table) => table.name).join(', ')} RESTART IDENTITY CASCADE`;

  return {
    app,
    prisma,
    reset: async () => {
      // Its only public way to forget everything; it goes on counting afterwards.
      attempts.onApplicationShutdown();
      await prisma.$executeRawUnsafe(truncate);
    },
    close: () => app.close(),
  };
}
