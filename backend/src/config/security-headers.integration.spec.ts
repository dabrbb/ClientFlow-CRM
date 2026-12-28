// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/prisma/prisma.service';
import { setupSwagger } from 'src/swagger/setup-swagger';
import { setupCors } from './cors';
import { setupSecurityHeaders } from './security-headers';

const ORIGIN = 'http://localhost:5173';

describe('security headers', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication<INestApplication<App>>();
    app.useLogger(false);
    // The same order as main.ts.
    setupSecurityHeaders(app);
    setupCors(app, ORIGIN);
    setupSwagger(app, 'development');
    await app.init();
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['a success', '/', 200],
    ['a refused request', '/clients', 401],
    ['an unknown route', '/nothing-here', 404],
    ['the Swagger page', '/api/docs', 200],
  ])('are sent with %s', async (_name, url, status) => {
    const { headers } = await request(app.getHttpServer()).get(url).expect(status);

    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).toContain("script-src 'self'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(headers['referrer-policy']).toBe('no-referrer');
  });

  it('do not name the framework', async () => {
    const { headers } = await request(app.getHttpServer()).get('/');

    expect(headers).not.toHaveProperty('x-powered-by');
  });

  it('do not ask for HTTPS, which the API does not speak', async () => {
    const { headers } = await request(app.getHttpServer()).get('/api/docs');

    expect(headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(headers).not.toHaveProperty('strict-transport-security');
  });

  it('leave CORS working, the preflight included', async () => {
    const server = app.getHttpServer();
    const preflight = await request(server)
      .options('/clients')
      .set('Origin', ORIGIN)
      .set('Access-Control-Request-Method', 'GET')
      .expect(204);
    const answer = await request(server).get('/').set('Origin', ORIGIN).expect(200);

    expect(preflight.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(preflight.headers['x-content-type-options']).toBe('nosniff');
    expect(answer.headers['access-control-allow-origin']).toBe(ORIGIN);
  });
});
