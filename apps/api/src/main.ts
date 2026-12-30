import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { JsonLogger } from './json-logger';
import { isCookieRequestOriginAllowed } from './auth/cookie-origin';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(new JsonLogger());
  app.setGlobalPrefix('api/v1');
  const swagger = new DocumentBuilder().setTitle('AI Nexus API').setDescription('Tenant-aware business automation API').setVersion('0.1.0').addCookieAuth('access_token').build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));
  app.use(helmet());
  app.use(cookieParser());
  const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
  app.use((req: Request, res: Response, next: NextFunction) => {
    const hasSessionCookie = Boolean(req.cookies?.access_token || req.cookies?.refresh_token);
    if (!isCookieRequestOriginAllowed(req.method, hasSessionCookie, req.get('origin'), webOrigin)) {
      return res.status(403).json({ statusCode: 403, message: 'Origin is not allowed' });
    }
    return next();
  });
  app.enableCors({ origin: webOrigin, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.listen(Number(process.env.PORT ?? process.env.API_PORT ?? 4000));
}
void bootstrap();
