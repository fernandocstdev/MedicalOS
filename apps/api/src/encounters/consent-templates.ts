import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { ConsentTemplateInput } from '@medicalos/validations';

const SELECT = { id: true, title: true, procedure: true, risks: true, benefits: true, alternatives: true, authorization: true } satisfies Prisma.ConsentTemplateSelect;
export type ConsentTemplateDto = Prisma.ConsentTemplateGetPayload<{ select: typeof SELECT }>;

/** Textos de consentimiento de la clínica. Al emitir se copian: cambiarlos o borrarlos no toca lo emitido. */
@Injectable()
export class ConsentTemplatesService {
  list(db: PrismaClient): Promise<ConsentTemplateDto[]> {
    return db.consentTemplate.findMany({ select: SELECT, orderBy: { title: 'asc' } });
  }

  create(db: PrismaClient, input: ConsentTemplateInput): Promise<ConsentTemplateDto> {
    return withConflictCheck(() => db.consentTemplate.create({ data: input, select: SELECT }));
  }

  /** Reemplaza el texto completo. */
  replace(db: PrismaClient, id: string, input: ConsentTemplateInput): Promise<ConsentTemplateDto> {
    return withConflictCheck(() => db.consentTemplate.update({ where: { id }, data: { ...input, alternatives: input.alternatives ?? null }, select: SELECT }));
  }

  async remove(db: PrismaClient, id: string): Promise<{ id: string }> {
    return withConflictCheck(() => db.consentTemplate.delete({ where: { id }, select: { id: true } }));
  }
}

/** `NAME_TAKEN`: ya hay uno con ese título (sin distinguir mayúsculas). */
async function withConflictCheck<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw new ConflictException({ code: 'NAME_TAKEN', message: 'A consent text with this title already exists' });
      if (error.code === 'P2025') throw new NotFoundException('Consent text not found');
    }
    throw error;
  }
}
