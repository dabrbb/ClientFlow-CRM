import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { REFRESH_COOKIE } from 'src/auth/refresh-cookie';

export const SWAGGER_PATH = 'api/docs';
export const BEARER_AUTH = 'bearer';
export const REFRESH_COOKIE_AUTH = 'refresh-cookie';

// Kept apart from main.ts so tests can build the same document from the real AppModule.
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('ClientFlow CRM API')
    .setDescription(
      'REST API of ClientFlow CRM: clients, deals, tasks, notes, dashboard and audit log.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Access token from POST /auth/login or /auth/invitation/accept',
      },
      BEARER_AUTH,
    )
    .addCookieAuth(
      REFRESH_COOKIE,
      {
        type: 'apiKey',
        in: 'cookie',
        description:
          'The refresh token. The browser stores and sends it, so nothing to fill in here',
      },
      REFRESH_COOKIE_AUTH,
    )
    .build();

  return SwaggerModule.createDocument(app, config);
}

// UI at /api/docs, raw JSON at /api/docs-json. Nothing is registered when NODE_ENV is
// "production" (both URLs then answer 404); any other value, or none, keeps the docs on.
// Returns whether the docs were enabled.
export function setupSwagger(
  app: INestApplication,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  if (nodeEnv === 'production') {
    return false;
  }

  SwaggerModule.setup(SWAGGER_PATH, app, buildOpenApiDocument(app));
  return true;
}
