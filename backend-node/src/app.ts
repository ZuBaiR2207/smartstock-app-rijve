import 'reflect-metadata';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Express } from 'express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { requestIdMiddleware } from './common/request-id';
import { validationExceptionFactory } from './common/validation';
import { AppConfigService } from './config/app-config.service';
import { loadEnv } from './config/load-env';

/**
 * Builds the fully configured application without binding a port, so both the
 * local server (main.ts) and the serverless entry (api/index.js) share one
 * setup. Serverless platforms keep no listener; they hand the platform a
 * request handler instead.
 */
export async function createApp(): Promise<INestApplication> {
  // Read the project .env before anything asks for a variable. Real
  // environment variables (Vercel, Render, Docker) always win.
  loadEnv();

  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(AppConfigService);
  app.useLogger(new Logger('SmartStock'));

  app.use(requestIdMiddleware);
  app.useGlobalPipes(
    new ValidationPipe({
      // Unknown properties are ignored, like Jackson's default in the Spring app.
      whitelist: false,
      forbidNonWhitelisted: false,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableCors({
    origin: config.corsAllowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    credentials: true,
  });

  app.enableShutdownHooks();
  return app;
}

let handlerPromise: Promise<Express> | undefined;

/**
 * The serverless request handler, built once per warm instance. The underlying
 * connection pool is reused across invocations, so the platform does not open
 * a fresh database connection on every request.
 */
export function getServerHandler(): Promise<Express> {
  handlerPromise ??= (async () => {
    const app = await createApp();
    await app.init();
    return app.getHttpAdapter().getInstance() as Express;
  })();
  return handlerPromise;
}
