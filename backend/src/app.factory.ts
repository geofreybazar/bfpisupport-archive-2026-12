import 'reflect-metadata';
import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { DiscoveryService, NestFactory, Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { ApiError } from './common/errors/api-error.js';
import { assertRoutesDeclareAuth, collectRouteAuth } from './common/security/route-auth-check.js';
import { env } from './config/env.js';

/** Builds the configured app; used by main.ts and the API test harness so both run the same stack. */
export async function createApp(): Promise<INestApplication> {
  env(); // validate the environment first; fail fast with variable names only
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'],
  });

  app.set('trust proxy', 'loopback'); // the TLS reverse proxy runs on the same host (R-20)
  app.setGlobalPrefix('api/v1');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          fontSrc: ["'self'"],
          formAction: ["'self'"],
        },
      },
      strictTransportSecurity: { maxAge: 31_536_000, includeSubDomains: true },
    }),
  );
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '256kb' });
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) =>
        new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
          fields: issues.map((i) => ({
            path: (i.path ?? [])
              .map((p) => (typeof p === 'object' ? String(p.key) : String(p)))
              .join('.'),
            code: 'invalid',
            message: i.message,
          })),
        }),
    }),
  );
  app.enableShutdownHooks();

  assertRoutesDeclareAuth(collectRouteAuth(app.get(DiscoveryService), app.get(Reflector)));
  return app;
}
