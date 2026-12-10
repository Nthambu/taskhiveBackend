import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { HealthController } from './health.controller.js';
import { PayoutsModule } from './payouts/payouts.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { QualificationModule } from './qualification/qualification.module.js';
import { SeedService } from './seed/seed.service.js';
import { SubmissionsModule } from './submissions/submissions.module.js';
import { UsersModule } from './users/users.module.js';
import { WalletModule } from './wallet/wallet.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // ConfigModule must come first so .env is loaded before the rest read process.env.
    ConfigModule.forRoot({ isGlobal: true }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'taskhive-api',
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    TypeOrmModule.forRoot({
        type: 'postgres' as const,
        host: process.env.DB_HOST,
        password: process.env.DB_PASSWORD,
        username: process.env.DB_USER,
        port: Number(process.env.DB_PORT),
        database: process.env.DB_NAME ?? 'postgres',
        ssl: process.env.DB_SSL !== 'false' ? { rejectUnauthorized: false } : false,
        autoLoadEntities: true,
        synchronize: true,
    }),
    UsersModule,
    AuthModule,
    QualificationModule,
    ProjectsModule,
    WalletModule,
    SubmissionsModule,
    PayoutsModule,
  ],
  controllers: [HealthController],
  providers: [SeedService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
