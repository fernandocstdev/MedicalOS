import { ConflictException, Injectable } from '@nestjs/common';
import { publicPrisma, type PrismaClient, type Tenant } from '@medicalos/db';
import type { ClinicSettingsInput, PrivacyNoticeSettingsInput } from '@medicalos/validations';
import { TenantDirectoryService } from '../tenancy/tenant-directory.service';

/** Datos públicos con los que el web arma el aviso de privacidad de la clínica. */
export interface PrivacyNoticeDto {
  clinicName:     string;
  legalName:      string | null;
  privacyAddress: string | null;
  privacyEmail:   string | null;
  privacyPhone:   string | null;
  updatedAt:      string | null;
  /** true cuando razón social, domicilio y correo están capturados */
  complete:       boolean;
}

export function toPrivacyNotice(tenant: Tenant): PrivacyNoticeDto {
  return {
    clinicName:     tenant.name,
    legalName:      tenant.legalName,
    privacyAddress: tenant.privacyAddress,
    privacyEmail:   tenant.privacyEmail,
    privacyPhone:   tenant.privacyPhone,
    updatedAt:      tenant.privacyNoticeUpdatedAt?.toISOString() ?? null,
    complete:       Boolean(tenant.legalName && tenant.privacyAddress && tenant.privacyEmail),
  };
}

/** Lo que una clínica necesita para operar, y si ya lo tiene. Se deduce de sus datos: no hay avance que se desfase. */
export interface OnboardingDto {
  /** El asistente ya se terminó o se dejó para después */
  completed:  boolean;
  /** La lista "Primeros pasos" se ocultó */
  listHidden: boolean;
  steps: {
    /** Una sucursal activa con domicilio */
    clinic:   boolean;
    /** Al menos un médico con perfil */
    provider: boolean;
    /** Al menos un médico con horario */
    schedule: boolean;
    /** Al menos un servicio activo */
    services: boolean;
    /** Aviso de privacidad publicado */
    privacy:  boolean;
  };
  /** Hay más personas que quien la registró (opcional: no cuenta como pendiente) */
  hasTeam: boolean;
}

@Injectable()
export class ClinicService {
  constructor(private readonly tenantDirectory: TenantDirectoryService) {}

  async updatePrivacyNotice(tenant: Tenant, input: PrivacyNoticeSettingsInput): Promise<PrivacyNoticeDto & { id: string }> {
    const updated = await publicPrisma.tenant.update({
      where: { id: tenant.id },
      data:  {
        legalName:              input.legalName,
        privacyAddress:         input.privacyAddress,
        privacyEmail:           input.privacyEmail,
        privacyPhone:           input.privacyPhone ?? null,
        privacyNoticeUpdatedAt: new Date(),
      },
    });
    // Que el aviso publicado refleje el cambio sin esperar la caché de 30 s
    this.tenantDirectory.invalidate(tenant.slug);
    return { id: updated.id, ...toPrivacyNotice(updated) };
  }

  async updateSettings(db: PrismaClient, tenant: Tenant, { timezone }: ClinicSettingsInput): Promise<{ id: string; timezone: string }> {
    // Las citas se guardan en UTC: con otra zona, las 10:00 ya agendadas pasarían a verse a otra hora
    if (timezone !== tenant.timezone && await db.appointment.findFirst({ select: { id: true } })) {
      throw new ConflictException({ code: 'HAS_APPOINTMENTS', message: 'The time zone cannot change once there are appointments' });
    }
    const updated = await publicPrisma.tenant.update({ where: { id: tenant.id }, data: { timezone } });
    this.tenantDirectory.invalidate(tenant.slug);
    return { id: updated.id, timezone: updated.timezone };
  }

  async onboarding(db: PrismaClient, { id }: Tenant): Promise<OnboardingDto> {
    const only = { select: { id: true } } as const;
    const [tenant, branch, provider, schedule, service, users] = await Promise.all([
      // Directo de la base, no de la caché: con varias instancias, el inicio regresaría al asistente recién cerrado
      publicPrisma.tenant.findUniqueOrThrow({ where: { id } }),
      db.branch.findFirst({ where: { isActive: true, address: { not: null } }, ...only }),
      db.provider.findFirst(only),
      db.schedule.findFirst(only),
      db.service.findFirst({ where: { isActive: true }, ...only }),
      db.user.count({ where: { isActive: true } }),
    ]);
    return {
      completed:  tenant.onboardingCompletedAt !== null,
      listHidden: tenant.setupListHiddenAt !== null,
      steps: {
        clinic: branch !== null, provider: provider !== null, schedule: schedule !== null, services: service !== null,
        privacy: toPrivacyNotice(tenant).complete,
      },
      hasTeam: users > 1,
    };
  }

  async completeOnboarding(tenant: Tenant): Promise<void> {
    // `updateMany` con la condición conserva la primera fecha si se repite
    await publicPrisma.tenant.updateMany({
      where: { id: tenant.id, onboardingCompletedAt: null }, data: { onboardingCompletedAt: new Date() },
    });
    this.tenantDirectory.invalidate(tenant.slug);
  }

  async hideSetupList(tenant: Tenant): Promise<void> {
    await publicPrisma.tenant.updateMany({
      where: { id: tenant.id, setupListHiddenAt: null }, data: { setupListHiddenAt: new Date() },
    });
    this.tenantDirectory.invalidate(tenant.slug);
  }
}
