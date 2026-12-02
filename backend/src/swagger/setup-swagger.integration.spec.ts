// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/prisma/prisma.service';
import { BEARER_AUTH, buildOpenApiDocument, setupSwagger } from './setup-swagger';

// The real AppModule with only PrismaService replaced, so the document is built from the real
// controllers the same way main.ts does it.
const createApp = async (nodeEnv: string | undefined): Promise<INestApplication<App>> => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useLogger(false);
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  setupSwagger(app, nodeEnv);
  await app.init();
  return app;
};

describe('Swagger setup in development', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp('development');
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('builds a document with the API title and a bearer JWT scheme', () => {
    const document = buildOpenApiDocument(app);

    expect(document.info).toMatchObject({ title: 'ClientFlow CRM API', version: '1.0' });
    expect(document.components?.securitySchemes?.[BEARER_AUTH]).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  });

  it('lists the routes of the real controllers', () => {
    const paths = Object.keys(buildOpenApiDocument(app).paths);

    expect(paths).toEqual(
      expect.arrayContaining([
        '/auth/login',
        '/clients',
        '/clients/{id}',
        '/deals/{id}',
        '/tasks/{id}/status',
        '/dashboard',
        '/activity',
      ]),
    );
  });

  it('serves the raw document at /api/docs-json', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200);

    expect(res.body).toMatchObject({ openapi: expect.any(String) as string });
  });

  it('serves the UI at /api/docs without a token', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs').expect(200);

    expect(res.headers['content-type']).toContain('text/html');
  });
});

describe('Swagger setup in production', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp('production');
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('reports that the docs were not enabled', () => {
    expect(setupSwagger(app, 'production')).toBe(false);
  });

  it.each(['/api/docs', '/api/docs-json', '/api/docs/swagger-ui-init.js'])(
    '%s answers 404 in the same error shape as any unknown route',
    async (url) => {
      const res = await request(app.getHttpServer()).get(url).expect(404);

      expect(res.body).toMatchObject({ statusCode: 404, error: 'Not Found', path: url });
    },
  );

  it('does not affect the API itself', async () => {
    await request(app.getHttpServer()).get('/clients').expect(401);
  });
});

describe('Swagger setup with NODE_ENV values other than production', () => {
  it.each([undefined, 'development', 'test'])(
    'is enabled for %s',
    async (nodeEnv) => {
      const app = await createApp(nodeEnv);
      try {
        await request(app.getHttpServer()).get('/api/docs-json').expect(200);
      } finally {
        await app.close();
      }
    },
    30000,
  );
});
