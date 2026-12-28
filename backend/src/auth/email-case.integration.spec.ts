// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma, Role, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/prisma/prisma.service';

// The real AppModule over one user in memory. Like PostgreSQL, it compares emails exactly, so only
// the normalization can make the cases below pass. Invitations are covered by test/invitations.e2e-spec.ts.
describe('Login ignores the case of the email', () => {
  let app: INestApplication<App>;
  let users: User[];
  let passwordHash: string;

  const prisma = {
    user: {
      findUnique: ({ where }: Prisma.UserFindUniqueArgs) =>
        Promise.resolve(users.find((u) => u.email === where.email || u.id === where.id) ?? null),
      update: ({ where }: Prisma.UserUpdateArgs) =>
        Promise.resolve(users.find((u) => u.id === where.id)),
    },
  };

  beforeAll(async () => {
    passwordHash = await bcrypt.hash('secret123', 4);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication<INestApplication<App>>();
    app.useLogger(false);
    // The same pipe as src/main.ts.
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    users = [
      {
        id: 1,
        email: 'anna@example.com',
        name: 'Anna',
        passwordHash,
        hashedRefreshToken: null,
        disabledAt: null,
        role: Role.MANAGER,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      },
    ];
  });

  const login = (email: string, password = 'secret123') =>
    request(app.getHttpServer()).post('/auth/login').send({ email, password });

  it('signs in with any case, and still checks the password', async () => {
    for (const email of ['anna@example.com', 'ANNA@EXAMPLE.COM', 'aNNa@example.Com']) {
      await login(email).expect(200);
    }
    await login('ANNA@example.com', 'SECRET123').expect(401);
  });

  it('does not trim: spaces around the address are a 400', async () => {
    await login(' anna@example.com').expect(400);
    await login('anna@example.com ').expect(400);
  });
});
