import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { clientIpMiddleware } from './common/client-ip.middleware';
import { API_CONFIG, type ApiConfig } from './config/api-config';

const DEFAULT_PORT = 3001;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // La firma de los avisos de Stripe se calcula sobre el cuerpo tal como llegó
    rawBody: true,
  });
  app.disable('x-powered-by');

  const { internalApiKey } = app.get<ApiConfig>(API_CONFIG);
  if (!internalApiKey) new Logger('Bootstrap').warn('INTERNAL_API_KEY sin configurar: la bitácora guarda la IP del servidor web');
  app.use(clientIpMiddleware(internalApiKey));

  app.enableCors({ origin: process.env.APP_URL ?? 'http://localhost:3000', credentials: true });
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT) || DEFAULT_PORT);
}

void bootstrap();
