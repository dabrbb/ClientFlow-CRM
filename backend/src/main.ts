import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { setupSwagger } from 'src/swagger/setup-swagger';

async function start() {
  const app = await NestFactory.create(AppModule);

  // Run onModuleDestroy hooks (PrismaService disconnects) on SIGTERM/SIGINT, e.g. `docker stop`.
  app.enableShutdownHooks();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  setupSwagger(app);

  await app.listen(process.env.PORT ?? 3000);
}
void start();
