import type { Prisma, Provider, PrismaClient, User } from '@medicalos/db';
import { ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';

/**
 * Quién lee una consulta (ADR 0007):
 * - `FULL`: la nota completa. Quien la atiende, y Médico y Administrador si la especialidad no es confidencial.
 *   Una confidencial (psicología), solo sus profesionales: tampoco el administrador.
 * - `VITALS`: solo signos vitales (Enfermería, si no es confidencial).
 * - `NONE`: solo que existe (fecha, especialidad y profesional).
 */
export type EncounterAccess = 'FULL' | 'VITALS' | 'NONE';

export interface Viewer {
  user:     Pick<User, 'id' | 'role'>;
  /** Perfil de médico de quien consulta, si lo tiene */
  provider: Pick<Provider, 'id' | 'specialtyId'> | null;
}

export async function viewerOf(db: PrismaClient, user: Pick<User, 'id' | 'role'>): Promise<Viewer> {
  const provider = hasRole(user.role, ENCOUNTER_WRITE_ROLES)
    ? await db.provider.findUnique({ where: { userId: user.id }, select: { id: true, specialtyId: true } })
    : null;
  return { user, provider };
}

export function encounterAccess(
  { user, provider }: Viewer,
  encounter: { providerId: string | null; specialty: { id: string; confidential: boolean } },
): EncounterAccess {
  if (provider && provider.id === encounter.providerId) return 'FULL';
  if (encounter.specialty.confidential) return provider?.specialtyId === encounter.specialty.id ? 'FULL' : 'NONE';
  if (hasRole(user.role, ENCOUNTER_WRITE_ROLES)) return 'FULL';
  return user.role === 'NURSE' ? 'VITALS' : 'NONE';
}

/**
 * Consultas cuya confidencialidad no le impide leer algo ligado a ellas. Es el filtro de `encounterAccess` para
 * especialidades confidenciales; el permiso por rol se revisa aparte.
 */
export function readableConfidentiality({ provider }: Viewer): Prisma.EncounterWhereInput {
  return { OR: [
    { specialtyRecord: { specialty: { confidential: false } } },
    ...(provider ? [{ providerId: provider.id }] : []),
    ...(provider?.specialtyId ? [{ specialtyRecord: { specialtyId: provider.specialtyId } }] : []),
  ] };
}
