import { Controller, Get, Ip, Query } from '@nestjs/common';
import { AUDIT_ROLES } from '@medicalos/types';
import { auditLogQuerySchema, type AuditLogQuery } from '@medicalos/validations';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AuditLogService } from './audit-log.service';
import { AuditService } from './audit.service';

/** Quién vio o cambió qué. Solo lectura: nadie modifica la bitácora. */
@Controller('audit-logs')
@Roles(...AUDIT_ROLES)
export class AuditLogController {
  constructor(private readonly logs: AuditLogService, private readonly audit: AuditService) {}

  @Get()
  async list(
    @CurrentContext() { db, tenant, user }: RequestContext,
    @Query(new ZodValidationPipe(auditLogQuerySchema)) query: AuditLogQuery,
    @Ip() ip: string,
  ) {
    const page = await this.logs.list(db, tenant.timezone, user, query);
    // A nombre del paciente si se filtró por uno, para que aparezca entre sus accesos; si no, de quien consulta
    await this.audit.record(db, {
      userId: user.id, action: 'audit.read', ipAddress: ip,
      ...(page.patient ? { entityType: 'Patient', entityId: page.patient.id } : { entityType: 'User', entityId: user.id }),
    });
    return page;
  }
}
