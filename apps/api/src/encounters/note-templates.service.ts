import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient, type User } from '@medicalos/db';
import { NOTE_TEMPLATE_FIELDS, type NoteTemplateInput } from '@medicalos/validations';
import { viewerOf } from './encounter-access';
import { forbidden } from './encounters.service';

type Actor = Pick<User, 'id' | 'role'>;
const SELECT = { id: true, name: true, currentIllness: true, physicalExam: true, plan: true, prognosis: true } satisfies Prisma.NoteTemplateSelect;
export type NoteTemplateDto = Prisma.NoteTemplateGetPayload<{ select: typeof SELECT }>;

const MAX_TEMPLATES = 50;

/** Plantillas de nota: cada profesional tiene las suyas y nadie más las ve. */
@Injectable()
export class NoteTemplatesService {
  async list(db: PrismaClient, user: Actor): Promise<NoteTemplateDto[]> {
    const { provider } = await viewerOf(db, user);
    return provider ? db.noteTemplate.findMany({ where: { providerId: provider.id }, select: SELECT, orderBy: { name: 'asc' } }) : [];
  }

  async create(db: PrismaClient, user: Actor, input: NoteTemplateInput): Promise<NoteTemplateDto> {
    const providerId = await this.providerId(db, user);
    if (await db.noteTemplate.count({ where: { providerId } }) >= MAX_TEMPLATES) {
      throw new ConflictException({ code: 'TEMPLATE_LIMIT', message: `At most ${MAX_TEMPLATES} templates` });
    }
    return uniqueName(() => db.noteTemplate.create({ data: { ...contentOf(input), providerId }, select: SELECT }));
  }

  /** Reemplaza la plantilla completa: lo que no se envía queda vacío. */
  async replace(db: PrismaClient, user: Actor, id: string, input: NoteTemplateInput): Promise<NoteTemplateDto> {
    const providerId = await this.providerId(db, user);
    const { count } = await uniqueName(() => db.noteTemplate.updateMany({ where: { id, providerId }, data: contentOf(input) }));
    if (count === 0) throw new NotFoundException('Template not found');
    return db.noteTemplate.findUniqueOrThrow({ where: { id }, select: SELECT });
  }

  async remove(db: PrismaClient, user: Actor, id: string): Promise<{ id: string }> {
    const providerId = await this.providerId(db, user);
    const { count } = await db.noteTemplate.deleteMany({ where: { id, providerId } });
    if (count === 0) throw new NotFoundException('Template not found');
    return { id };
  }

  private async providerId(db: PrismaClient, user: Actor): Promise<string> {
    const { provider } = await viewerOf(db, user);
    if (!provider) throw forbidden('NO_PROVIDER_PROFILE', 'Only a provider has note templates');
    return provider.id;
  }
}

const contentOf = (input: NoteTemplateInput) => ({
  name: input.name, ...Object.fromEntries(NOTE_TEMPLATE_FIELDS.map((field) => [field, input[field] ?? null])),
});

/** `NAME_TAKEN`: ya tiene una con ese nombre (sin distinguir mayúsculas). */
async function uniqueName<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException({ code: 'NAME_TAKEN', message: 'A template with this name already exists' });
    }
    throw error;
  }
}
