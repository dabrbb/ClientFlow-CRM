// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/prisma/prisma.service';
import { setupCors } from './cors';

const ALLOWED = 'http://localhost:5173';
const FOREIGN = 'http://evil.example.com';

// setupCors(app, undefined) falls back to process.env.CORS_ORIGIN, and a developer's
// backend/.env may define it (@prisma/client loads that file). Clear it so the tests depend only
// on the value they pass in.
const savedCorsOrigin = process.env.CORS_ORIGIN;
beforeAll(() => {
  delete process.env.CORS_ORIGIN;
});
afterAll(() => {
  if (savedCorsOrigin !== undefined) process.env.CORS_ORIGIN = savedCorsOrigin;
});

// The real AppModule (global filter, guards) with only PrismaService replaced, wired like main.ts.
const createApp = async (origins: string | undefined): Promise<INestApplication<App>> => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useLogger(false);
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  setupCors(app, origins);
  await app.init();
  return app;
};

describe('CORS with CORS_ORIGIN set', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp(`${ALLOWED},http://127.0.0.1:5173`);
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('answers the preflight of a protected route without a token', async () => {
    const res = await request(app.getHttpServer())
      .options('/clients')
      .set('Origin', ALLOWED)
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization')
      .expect(204);

    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-headers']).toBe('Authorization,Content-Type');
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    expect(res.headers['vary']).toContain('Origin');
  });

  it('allows the second configured origin', async () => {
    const res = await request(app.getHttpServer())
      .options('/auth/login')
      .set('Origin', 'http://127.0.0.1:5173')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);

    expect(res.headers['access-control-allow-origin']).toBe('http://127.0.0.1:5173');
  });

  it('adds the header to a real response, so the browser can read a 401 and refresh', async () => {
    const res = await request(app.getHttpServer())
      .get('/clients')
      .set('Origin', ALLOWED)
      .expect(401);

    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.body).toMatchObject({ statusCode: 401 });
  });

  it('does not allow another origin on the preflight', async () => {
    const res = await request(app.getHttpServer())
      .options('/clients')
      .set('Origin', FOREIGN)
      .set('Access-Control-Request-Method', 'GET')
      .expect(204);

    // Without Access-Control-Allow-Origin the browser rejects the preflight, whatever else is sent.
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('does not allow another origin on a real request', async () => {
    const res = await request(app.getHttpServer()).get('/').set('Origin', FOREIGN).expect(200);

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it.each([
    ['a different port', 'http://localhost:3000'],
    ['a different scheme', 'https://localhost:5173'],
    ['a lookalike host', 'http://localhost:5173.evil.example.com'],
    ['the null origin', 'null'],
  ])('does not allow %s', async (_label, origin) => {
    const res = await request(app.getHttpServer()).get('/').set('Origin', origin).expect(200);

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('adds nothing for requests without an Origin header', async () => {
    const res = await request(app.getHttpServer()).get('/').expect(200);

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe.each([undefined, ''])('CORS with CORS_ORIGIN %p', (origins) => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp(origins);
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('is off: no CORS header for any origin, preflight included', async () => {
    const real = await request(app.getHttpServer()).get('/').set('Origin', ALLOWED).expect(200);
    const preflight = await request(app.getHttpServer())
      .options('/clients')
      .set('Origin', ALLOWED)
      .set('Access-Control-Request-Method', 'GET');

    expect(real.headers['access-control-allow-origin']).toBeUndefined();
    expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
  });
});
