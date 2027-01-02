import { Controller, Get, Ip, Query } from '@nestjs/common';
import { ACTIVITY_REPORT_ROLES, INCOME_REPORT_ROLES } from '@medicalos/types';
import { reportQuerySchema, reportSeriesQuerySchema, type ReportQuery, type ReportSeriesQuery } from '@medicalos/validations';
import { AuditService } from '../audit/audit.service';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ReportsService } from './reports.service';

/** Los reportes son totales, sin datos de pacientes; la descarga de pagos sí los nombra y por eso se audita. */
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService, private readonly audit: AuditService) {}

  @Get('income')
  @Roles(...INCOME_REPORT_ROLES)
  income(@CurrentContext() { db, tenant }: RequestContext, @Query(new ZodValidationPipe(reportSeriesQuerySchema)) query: ReportSeriesQuery) {
    return this.reports.income(db, tenant.timezone, query);
  }

  @Get('activity')
  @Roles(...ACTIVITY_REPORT_ROLES)
  activity(@CurrentContext() { db, tenant }: RequestContext, @Query(new ZodValidationPipe(reportSeriesQuerySchema)) query: ReportSeriesQuery) {
    return this.reports.activity(db, tenant.timezone, query);
  }

  @Get('payments')
  @Roles(...INCOME_REPORT_ROLES)
  async payments(@CurrentContext() { db, tenant, user }: RequestContext, @Query(new ZodValidationPipe(reportQuerySchema)) query: ReportQuery, @Ip() ip: string) {
    // `@Audit()` necesita el id de una entidad y aquí son muchas: se registra a nombre de quien descarga
    await this.audit.record(db, { userId: user.id, action: 'report.payments.export', entityType: 'User', entityId: user.id, ipAddress: ip });
    return this.reports.payments(db, tenant.timezone, query);
  }
}
