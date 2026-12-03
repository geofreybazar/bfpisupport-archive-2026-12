import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, DiscoveryModule } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';
import { AuthGuard } from './common/guards/auth.guard.js';
import { CsrfGuard } from './common/guards/csrf.guard.js';
import { PolicyGuard } from './common/guards/policy.guard.js';
import { requestIdMiddleware } from './common/middleware/request-id.middleware.js';
import { env } from './config/env.js';
import { HealthController } from './health.controller.js';
import { AttachmentsModule } from './modules/attachments/attachments.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { DashboardsModule } from './modules/dashboards/dashboards.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { JobsModule } from './modules/jobs/jobs.module.js';
import { OrganizationModule } from './modules/organization/organization.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { TicketsModule } from './modules/tickets/tickets.module.js';
import { WorkflowModule } from './modules/workflow/workflow.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

const spaDir = resolve(import.meta.dirname, '../../frontend/dist');

@Module({
  imports: [
    DiscoveryModule,
    // shortcut: in-memory throttler storage works for one process (R-02); use a shared store if scaled out.
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }],
      // API tests share one IP; rate limits get their own test with THROTTLE_IN_TESTS=1.
      skipIf: () => env().NODE_ENV === 'test' && process.env['THROTTLE_IN_TESTS'] !== '1',
    }),
    // Serve the built SPA from the same process when it exists (R-02); API routes are excluded.
    ...(existsSync(spaDir)
      ? [ServeStaticModule.forRoot({ rootPath: spaDir, exclude: ['/api/{*path}'] })]
      : []),
    PrismaModule,
    SettingsModule,
    IdentityModule,
    JobsModule,
    NotificationsModule,
    OrganizationModule,
    CatalogModule,
    AuditModule,
    AttachmentsModule,
    TicketsModule,
    WorkflowModule,
    DashboardsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    // Order matters: rate limit, then CSRF, then authenticate, then authorise (deny by default).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PolicyGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(requestIdMiddleware).forRoutes('*');
  }
}
