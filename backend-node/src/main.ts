import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { requestIdMiddleware } from './common/request-id';
import { validationExceptionFactory } from './common/validation';
import { AppConfigService } from './config/app-config.service';
import { loadEnv } from './config/load-env';

async function bootstrap(): Promise<void> {
  // Read the project .env before anything asks for a variable.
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

  await app.listen(config.port, '0.0.0.0');
  new Logger('SmartStock').log(`Listening on http://0.0.0.0:${config.port}`);
}

void bootstrap();
