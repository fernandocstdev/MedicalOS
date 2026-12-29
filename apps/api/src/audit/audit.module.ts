import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditLogController } from './audit-log.controller';
import { AuditLogService } from './audit-log.service';
import { AuditInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';

/** Global: cualquier módulo puede usar `@Audit()` o inyectar `AuditService` para casos manuales. */
@Global()
@Module({
  controllers: [AuditLogController],
  providers:   [AuditService, AuditLogService, { provide: APP_INTERCEPTOR, useClass: AuditInterceptor }],
  exports:     [AuditService],
})
export class AuditModule {}
