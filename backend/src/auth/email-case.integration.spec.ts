// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma, Role, User } from '@prisma/client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/prisma/prisma.service';

// The real AppModule over a small user table in memory. Like PostgreSQL, it compares emails exactly
// and refuses a second identical one, so only the normalization can make the cases below pass.
describe('Registration and login ignore the case of the email', () => {
  let app: INestApplication<App>;
  let users: User[];

  const prisma = {
    user: {
      findUnique: ({ where }: Prisma.UserFindUniqueArgs) =>
        Promise.resolve(users.find((u) => u.email === where.email || u.id === where.id) ?? null),
      create: ({ data }: Prisma.UserCreateArgs) => {
        if (users.some((u) => u.email === data.email)) {
          return Promise.reject(
            new Prisma.PrismaClientKnownRequestError('unique', {
              code: 'P2002',
              clientVersion: 'test',
            }),
          );
        }
        const user: User = {
          id: users.length + 1,
          email: data.email,
          name: data.name,
          passwordHash: data.passwordHash,
          hashedRefreshToken: null,
          disabledAt: null,
          role: Role.MANAGER,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        };
        users.push(user);
        return Promise.resolve(user);
      },
      update: ({ where }: Prisma.UserUpdateArgs) =>
        Promise.resolve(users.find((u) => u.id === where.id)),
    },
  };

  beforeAll(async () => {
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
    users = [];
  });

  const register = (email: string) =>
    request(app.getHttpServer())
      .post('/auth/register')
      .send({ name: 'Anna', email, password: 'secret123' });
  const login = (email: string, password = 'secret123') =>
    request(app.getHttpServer()).post('/auth/login').send({ email, password });

  it('stores and returns the address in lower case', async () => {
    const res = await register('Anna@Example.COM').expect(201);

    expect(res.body).toMatchObject({ user: { email: 'anna@example.com' } });
    expect(users.map((u) => u.email)).toEqual(['anna@example.com']);
  });

  it('signs in with any case, and still checks the password', async () => {
    await register('Anna@Example.com').expect(201);

    for (const email of ['anna@example.com', 'ANNA@EXAMPLE.COM', 'aNNa@example.Com']) {
      await login(email).expect(200);
    }
    await login('ANNA@example.com', 'SECRET123').expect(401);
  });

  it('answers 409 for an address that is taken in another case', async () => {
    await register('anna@example.com').expect(201);

    const res = await register('ANNA@Example.com').expect(409);

    expect(res.body).toMatchObject({ message: 'User with this email already exists' });
    expect(users).toHaveLength(1);
  });

  it('gives one 201 and one 409 for two parallel registrations in different case', async () => {
    const results = await Promise.all([register('Anna@example.com'), register('anna@EXAMPLE.com')]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(users).toHaveLength(1);
  });

  it('does not trim: spaces around the address are a 400', async () => {
    await register(' anna@example.com').expect(400);
    await login('anna@example.com ').expect(400);
    expect(users).toHaveLength(0);
  });
});
