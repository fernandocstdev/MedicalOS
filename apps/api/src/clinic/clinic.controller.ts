import { Body, Controller, Get, Headers, HttpCode, Inject, NotFoundException, Patch, Post } from '@nestjs/common';
import { CLINIC_SETTINGS_ROLES, resolveTenantSlug, TENANT_SLUG_HEADER } from '@medicalos/types';
import {
  clinicSettingsSchema, privacyNoticeSettingsSchema, type ClinicSettingsInput, type PrivacyNoticeSettingsInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { Public } from '../auth/public.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { AllowedInReadOnly } from '../auth/read-only.decorator';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { API_CONFIG, type ApiConfig } from '../config/api-config';
import { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import { ClinicService, toPrivacyNotice, type PrivacyNoticeDto } from './clinic.service';

const HIDDEN_TENANT_STATUSES = new Set(['SUSPENDED', 'CANCELLED']);

/** Configuración de la clínica. */
@Controller('clinic')
export class ClinicController {
  constructor(
    private readonly clinic:          ClinicService,
    private readonly tenantDirectory: TenantDirectoryService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  /**
   * Público: el aviso de privacidad debe poder leerlo el paciente sin cuenta.
   * Solo expone datos que la clínica publica a propósito; nunca ids ni datos del plan.
   */
  @Get('privacy-notice')
  @Public()
  async privacyNotice(
    @Headers(TENANT_SLUG_HEADER) slugHeader: string | undefined,
    @Headers('host') host: string | undefined,
  ): Promise<PrivacyNoticeDto> {
    const slug   = resolveTenantSlug(slugHeader, host, this.config.tenantBaseDomain);
    const tenant = slug ? await this.tenantDirectory.findBySlug(slug) : null;
    // Mismo 404 para inexistente y suspendida: no revelar qué clínicas existen
    if (!tenant || HIDDEN_TENANT_STATUSES.has(tenant.status)) throw new NotFoundException('Tenant not found');
    return toPrivacyNotice(tenant);
  }

  @Patch('privacy-notice')
  @AllowedInReadOnly()
  @Roles(...CLINIC_SETTINGS_ROLES)
  @Audit({ action: 'clinic.privacy_notice.update', entityType: 'Tenant', entityId: 'response.id' })
  updatePrivacyNotice(
    @CurrentContext() { tenant }: RequestContext,
    @Body(new ZodValidationPipe(privacyNoticeSettingsSchema)) input: PrivacyNoticeSettingsInput,
  ) {
    return this.clinic.updatePrivacyNotice(tenant, input);
  }

  /** Zona horaria. 409 `HAS_APPOINTMENTS` si ya hay citas: cambiarla las movería de hora. */
  @Patch('settings')
  @Roles(...CLINIC_SETTINGS_ROLES)
  @Audit({ action: 'clinic.settings.update', entityType: 'Tenant', entityId: 'response.id' })
  updateSettings(
    @CurrentContext() { db, tenant }: RequestContext,
    @Body(new ZodValidationPipe(clinicSettingsSchema)) input: ClinicSettingsInput,
  ) {
    return this.clinic.updateSettings(db, tenant, input);
  }

  /** Qué falta por configurar: lo usan el asistente inicial y la lista "Primeros pasos". */
  @Get('onboarding')
  @Roles(...CLINIC_SETTINGS_ROLES)
  onboarding(@CurrentContext() { db, tenant }: RequestContext) {
    return this.clinic.onboarding(db, tenant);
  }

  /** El asistente se terminó o se dejó para después: ya no se abre al entrar. */
  @Post('onboarding/completion')
  @AllowedInReadOnly()
  @HttpCode(204)
  @Roles(...CLINIC_SETTINGS_ROLES)
  completeOnboarding(@CurrentContext() { tenant }: RequestContext) {
    return this.clinic.completeOnboarding(tenant);
  }

  /** Oculta la lista "Primeros pasos" del inicio. */
  @Post('onboarding/hidden-list')
  @AllowedInReadOnly()
  @HttpCode(204)
  @Roles(...CLINIC_SETTINGS_ROLES)
  hideSetupList(@CurrentContext() { tenant }: RequestContext) {
    return this.clinic.hideSetupList(tenant);
  }
}
