import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, NotFoundException, Patch, Post, Put } from '@nestjs/common';
import { CLINIC_SETTINGS_ROLES, resolveTenantSlug, TENANT_SLUG_HEADER } from '@medicalos/types';
import {
  clinicLogoSchema, clinicSettingsSchema, fileUploadSchema, privacyNoticeSettingsSchema, reminderSettingsSchema,
  type ClinicLogoInput, type ClinicSettingsInput, type FileUploadInput, type PrivacyNoticeSettingsInput, type ReminderSettingsInput,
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
    if (!tenant || tenant.status === 'SUSPENDED') throw new NotFoundException('Tenant not found');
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

  /** Recordatorios de citas por correo. */
  @Get('reminders')
  @Roles(...CLINIC_SETTINGS_ROLES)
  reminders(@CurrentContext() { tenant }: RequestContext) {
    return this.clinic.reminders(tenant);
  }

  /** 409 `EMAIL_NOT_CONFIGURED` si se activan y el servidor no puede enviar correos. */
  @Patch('reminders')
  @Roles(...CLINIC_SETTINGS_ROLES)
  @Audit({ action: 'clinic.reminders.update', entityType: 'Tenant', entityId: 'response.id' })
  updateReminders(
    @CurrentContext() { tenant }: RequestContext,
    @Body(new ZodValidationPipe(reminderSettingsSchema)) input: ReminderSettingsInput,
  ) {
    return this.clinic.updateReminders(tenant, input);
  }

  /** Logotipo de los documentos impresos. */
  @Get('logo')
  @Roles(...CLINIC_SETTINGS_ROLES)
  logo(@CurrentContext() { tenant }: RequestContext) {
    return this.clinic.logo(tenant);
  }

  /** Primer paso para cambiarlo: el enlace con el que el navegador sube la imagen. Todavía no cambia nada. */
  @Post('logo/uploads')
  @Roles(...CLINIC_SETTINGS_ROLES)
  createLogoUpload(@CurrentContext() { tenant }: RequestContext, @Body(new ZodValidationPipe(fileUploadSchema)) input: FileUploadInput) {
    return this.clinic.createLogoUpload(tenant, input);
  }

  @Put('logo')
  @Roles(...CLINIC_SETTINGS_ROLES)
  @Audit({ action: 'clinic.logo.set', entityType: 'Tenant', entityId: 'response.id' })
  setLogo(@CurrentContext() { tenant }: RequestContext, @Body(new ZodValidationPipe(clinicLogoSchema)) { uploadId }: ClinicLogoInput) {
    return this.clinic.setLogo(tenant, uploadId);
  }

  @Delete('logo')
  @Roles(...CLINIC_SETTINGS_ROLES)
  @Audit({ action: 'clinic.logo.remove', entityType: 'Tenant', entityId: 'response.id' })
  removeLogo(@CurrentContext() { tenant }: RequestContext) {
    return this.clinic.removeLogo(tenant);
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
