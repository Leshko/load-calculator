import { Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { backupDatabase, DATA_DIR, ensureDataDirs } from './config.js';

async function bootstrap() {
  ensureDataDirs();
  backupDatabase();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // Photos arrive as text inside JSON, so bodies can be several megabytes.
  app.useBodyParser('json', { limit: '12mb' });
  // Behind a reverse proxy or tunnel on the home network, the visitor's real address is in X-Forwarded-For.
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  new Logger('Load').log(`Listening on port ${port}, data in ${DATA_DIR}`);
}
await bootstrap();
