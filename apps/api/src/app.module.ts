
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import * as Joi from 'joi';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerGuard } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { ApiModule } from './api/api.module';
import { HealthController } from './health.controller';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Resolve the repository env file from either ts-node source or compiled dist,
// with cwd fallbacks for `nest start` and workspace scripts.
const envFilePath = [
  resolve(__dirname, '../../../.env'),
  resolve(__dirname, '../../../../.env'),
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
].find(existsSync);

const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),

  DATABASE_URL: Joi.string().required(),

  JWT_ACCESS_SECRET: Joi.string().min(32).required(),

  JWT_REFRESH_SECRET: Joi.string().min(32).required(),

  API_PORT: Joi.number().default(4000),

  WEB_ORIGIN: Joi.string()
    .uri()
    .default('http://localhost:3000'),

  AI_SERVICE_URL: Joi.string()
    .uri()
    .default('http://localhost:8000'),

  REDIS_URL: Joi.string().default('redis://localhost:6379'),

  AI_SERVICE_TOKEN: Joi.string()
    .default('local-development-token-change-before-deploy'),
})
  .unknown(true)
  .custom((value, helpers) => {
    if (value.NODE_ENV === 'production') {
      const access = Joi.string()
        .min(32)
        .invalid('replace-with-at-least-32-random-characters')
        .validate(value.JWT_ACCESS_SECRET);

      const refresh = Joi.string()
        .min(32)
        .invalid('replace-with-a-different-32-random-character-secret')
        .validate(value.JWT_REFRESH_SECRET);

      const aiToken = Joi.string()
        .min(32)
        .invalid('local-development-token-change-before-deploy')
        .validate(value.AI_SERVICE_TOKEN);

      if (
        access.error ||
        refresh.error ||
        value.JWT_REFRESH_SECRET === value.JWT_ACCESS_SECRET ||
        aiToken.error
      ) {
        return helpers.error('any.invalid', {
          message: 'Production secrets must be strong and non-default.',
        });
      }
    }

    return value;
  });

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ...(envFilePath ? { envFilePath } : {}),
      validationSchema,
    }),

    ThrottlerModule.forRoot([
      { ttl: 60_000, limit: 120 },
    ]),

    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const redis = new URL(config.get<string>('REDIS_URL', 'redis://localhost:6379'));
        return {
          connection: {
            host: redis.hostname,
            port: Number(redis.port || 6379),
            ...(redis.password ? { password: decodeURIComponent(redis.password) } : {}),
          },
        };
      },
    }),

    PrismaModule,
    AuthModule,
    ApiModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
  controllers: [HealthController],
})
export class AppModule {}
