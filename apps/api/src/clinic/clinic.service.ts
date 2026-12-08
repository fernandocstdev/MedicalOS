import { Injectable } from '@nestjs/common';
import { publicPrisma, type Tenant } from '@medicalos/db';
import type { PrivacyNoticeSettingsInput } from '@medicalos/validations';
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
}
