import { Controller, Get } from '@nestjs/common';
import type { PrismaClient } from '@medicalos/db';
import { AGENDA_ROLES, isConfidentialSpecialty, specialtyKey } from '@medicalos/types';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { baseFormOf, describeForm } from '../encounters/encounter-forms';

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

/** Catálogo de especialidades de la clínica, para elegir la del perfil del médico. */
@Controller('specialties')
@Roles(...AGENDA_ROLES)
export class SpecialtiesController {
  @Get()
  async list(@CurrentContext() { db }: RequestContext) {
    const rows = await db.specialty.findMany({
      select: {
        id: true, name: true, confidential: true, searchName: true,
        forms: {
          select: { isActive: true, versions: { select: { version: true, baseVersion: true, definition: true }, orderBy: { version: 'desc' }, take: 1 } },
          orderBy: { createdAt: 'asc' }, take: 1,
        },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map(({ searchName, forms, ...specialty }) => ({
      ...specialty,
      /** Al iniciar la consulta aparecen sus campos propios; si no, solo la nota */
      hasForm: ['BASE', 'CUSTOM'].includes(describeForm(baseFormOf(searchName), forms[0]).status),
    }));
  }
}
