import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { AuthGuard } from './common/auth.js';
import { jwtSecret, WEB_DIR } from './config.js';
import { User } from './db/entities.js';
import { dbOptions } from './db/options.js';
import { ExercisesModule } from './exercises/exercises.module.js';
import { MeasurementsModule } from './measurements/measurements.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { RoutinesModule } from './routines/routines.module.js';
import { StatsModule } from './stats/stats.module.js';
import { TransferModule } from './transfer/transfer.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { UsersModule } from './users/users.module.js';
import { WorkoutsModule } from './workouts/workouts.module.js';

@Module({
  imports: [
    TypeOrmModule.forRoot(dbOptions),
    TypeOrmModule.forFeature([User]),
    // Logins last 180 days; changing the password ends them all at once.
    JwtModule.register({
      global: true,
      secret: jwtSecret(),
      signOptions: { expiresIn: '180d' },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    // The Angular app. Any address that is not /api/... gets index.html so its own links work.
    ServeStaticModule.forRoot({
      rootPath: WEB_DIR,
      exclude: ['/api/{*path}'],
      serveStaticOptions: {
        setHeaders: (
          res: { setHeader(name: string, value: string): void },
          path: string,
        ) => {
          // File names with a content hash never change; everything else is checked every time
          // so a new version reaches phones straight away.
          const hashed = /[.-][A-Za-z0-9_-]{8,}\.(js|css|woff2?)$/.test(path);
          res.setHeader(
            'Cache-Control',
            hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
          );
        },
      },
    }),
    AuthModule,
    UsersModule,
    ExercisesModule,
    RoutinesModule,
    WorkoutsModule,
    StatsModule,
    MeasurementsModule,
    NotificationsModule,
    UploadsModule,
    TransferModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
