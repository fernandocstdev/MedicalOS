import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { PatientTagColor } from '@medicalos/types';
import type { PatientTagInput, UpdatePatientTagInput } from '@medicalos/validations';

export interface PatientTagDto {
  id:       string;
  name:     string;
  color:    PatientTagColor;
  /** Pacientes activos que la tienen */
  patients: number;
}

const WITH_COUNT = { _count: { select: { patients: { where: { deletedAt: null } } } } } satisfies Prisma.PatientTagInclude;
const toDto = ({ id, name, color, _count }: Prisma.PatientTagGetPayload<{ include: typeof WITH_COUNT }>): PatientTagDto =>
  ({ id, name, color, patients: _count.patients });

/** Catálogo de etiquetas de la clínica. Ponerlas a un paciente va en `PATCH /patients/:id` (`tagIds`). */
@Injectable()
export class PatientTagsService {
  async list(db: PrismaClient): Promise<PatientTagDto[]> {
    return (await db.patientTag.findMany({ include: WITH_COUNT, orderBy: { name: 'asc' } })).map(toDto);
  }

  async create(db: PrismaClient, input: PatientTagInput): Promise<PatientTagDto> {
    return toDto(await withConflictCheck(() => db.patientTag.create({ data: input, include: WITH_COUNT })));
  }

  async update(db: PrismaClient, id: string, input: UpdatePatientTagInput): Promise<PatientTagDto> {
    return toDto(await withConflictCheck(() => db.patientTag.update({ where: { id }, data: input, include: WITH_COUNT })));
  }

  /** La quita también de los pacientes que la tenían. */
  async remove(db: PrismaClient, id: string): Promise<{ id: string }> {
    await withConflictCheck(() => db.patientTag.delete({ where: { id } }));
    return { id };
  }
}

/** `NAME_TAKEN`: ya hay una etiqueta con ese nombre (sin distinguir mayúsculas). */
async function withConflictCheck<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw new ConflictException({ code: 'NAME_TAKEN', message: 'A tag with this name already exists' });
      if (error.code === 'P2025') throw new NotFoundException('Tag not found');
    }
    throw error;
  }
}
