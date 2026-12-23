import { Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { DataSource } from 'typeorm';
import {
  backupDatabase,
  backupOpenDatabase,
  DATA_DIR,
  ensureDataDirs,
} from './config.js';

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

  const log = new Logger('Load');
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  log.log(`Listening on port ${port}, data in ${DATA_DIR}`);

  // A daily backup even when the server is never restarted.
  const db = app.get(DataSource);
  setInterval(
    () =>
      void backupOpenDatabase((sql, params) => db.query(sql, params)).catch(
        (err: unknown) => log.error(`Backup failed: ${String(err)}`),
      ),
    3 * 60 * 60 * 1000,
  ).unref();

  // As the only process in a container, nothing else ends us when Docker asks to stop.
  for (const signal of ['SIGTERM', 'SIGINT'] as const)
    process.once(signal, () => void app.close().finally(() => process.exit(0)));
}
await bootstrap();
