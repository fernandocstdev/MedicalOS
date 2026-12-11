import { Controller, Get } from '@nestjs/common';
import type { PrismaClient } from '@medicalos/db';
import { AGENDA_ROLES, isConfidentialSpecialty, specialtyKey } from '@medicalos/types';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';

/** Especialidad del catálogo que corresponde al texto del perfil; si es nueva, la agrega. */
export async function resolveSpecialtyId(db: Pick<PrismaClient, 'specialty'>, name: string): Promise<string> {
  const searchName = specialtyKey(name);
  const { id } = await db.specialty.upsert({
    where:  { searchName },
    update: {},
    create: { name: name.trim(), searchName, confidential: isConfidentialSpecialty(searchName) },
    select: { id: true },
  });
  return id;
}

/** Catálogo de especialidades de la clínica, para sugerirlas en el perfil del médico. */
@Controller('specialties')
@Roles(...AGENDA_ROLES)
export class SpecialtiesController {
  @Get()
  list(@CurrentContext() { db }: RequestContext) {
    return db.specialty.findMany({ select: { id: true, name: true, confidential: true }, orderBy: { name: 'asc' } });
  }
}
