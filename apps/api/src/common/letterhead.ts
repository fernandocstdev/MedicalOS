import type { Branch, Patient, Prisma, Provider, Tenant, User } from '@medicalos/db';
import type { StorageService } from '../storage/storage.service';

/** Lo que se imprime alrededor del contenido; copia al emitir, para reimprimir siempre lo mismo. */
export interface LetterheadDto {
  clinicName: string;
  branch:     { name: string; address: string | null; phone: string | null };
  provider:   { firstName: string; lastName: string; specialty: string; licenseNumber: string; degreeInstitution: string | null };
  /** Lo emitido antes de imprimir el número de expediente no lo trae */
  patient:    { firstName: string; lastName: string; dateOfBirth: string; sex: string; recordNumber?: number };
  /** Enlace temporal al logotipo con que se emitió */
  logoUrl:    string | null;
}

/** Como se guarda. Los emitidos antes de que hubiera logotipo no traen `logoKey`. */
type StoredLetterhead = Omit<LetterheadDto, 'logoUrl'> & { logoKey?: string | null };

export function buildLetterhead({ tenant, branch, provider, patient }: {
  tenant:   Pick<Tenant, 'name' | 'logoKey'>;
  branch:   Pick<Branch, 'name' | 'address' | 'phone'>;
  provider: Pick<Provider, 'specialty' | 'licenseNumber' | 'degreeInstitution'> & { user: Pick<User, 'firstName' | 'lastName'> };
  patient:  Pick<Patient, 'firstName' | 'lastName' | 'dateOfBirth' | 'sex' | 'recordNumber'>;
}): Prisma.InputJsonObject {
  const letterhead: StoredLetterhead = {
    clinicName: tenant.name,
    logoKey:    tenant.logoKey,
    branch:     { name: branch.name, address: branch.address, phone: branch.phone },
    provider:   {
      firstName: provider.user.firstName, lastName: provider.user.lastName,
      specialty: provider.specialty, licenseNumber: provider.licenseNumber, degreeInstitution: provider.degreeInstitution,
    },
    patient:    {
      firstName: patient.firstName, lastName: patient.lastName, dateOfBirth: patient.dateOfBirth.toISOString().slice(0, 10), sex: patient.sex,
      recordNumber: patient.recordNumber,
    },
  };
  return letterhead as unknown as Prisma.InputJsonObject;
}

export async function readLetterhead(storage: StorageService, stored: Prisma.JsonValue): Promise<LetterheadDto> {
  const { logoKey, ...letterhead } = stored as unknown as StoredLetterhead;
  return { ...letterhead, logoUrl: logoKey && storage.enabled ? await storage.downloadUrl(logoKey) : null };
}
