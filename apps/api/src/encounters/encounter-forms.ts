import { BadRequestException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import { BASE_FORMS, formChangesSchema, type BaseForm, type FormAnswers, type FormDefinition } from '@medicalos/validations';

export const FORM_NAME = 'Consulta';

export const isDuplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/**
 * Versión vigente del formulario de una especialidad, o `null` si no tiene. La primera vez copia el de fábrica a la
 * clínica; si el de fábrica avanzó y la clínica no lo ha modificado, publica la versión nueva.
 */
export async function currentFormVersionId(db: PrismaClient, specialty: { id: string; searchName: string }): Promise<string | null> {
  const base = BASE_FORMS[specialty.searchName] as (typeof BASE_FORMS)[string] | undefined;
  const find = async () => {
    const templates = await db.formTemplate.findMany({
      where:   { specialtyId: specialty.id },
      select:  { id: true, isActive: true, versions: { select: { id: true, version: true, baseVersion: true }, orderBy: { version: 'desc' }, take: 1 } },
      orderBy: { createdAt: 'asc' },
    });
    return { exists: templates.length > 0, active: templates.find(({ isActive }) => isActive) };
  };

  const { exists, active } = await find();
  const latest  = active?.versions[0];
  const missing = !exists && base !== undefined;
  const behind  = base !== undefined && latest !== undefined && latest.baseVersion !== null && latest.baseVersion < base.version;
  if (!missing && !behind) return latest?.id ?? null;

  const version = { version: (latest?.version ?? 0) + 1, baseVersion: base.version, definition: base.definition as unknown as Prisma.InputJsonObject };
  try {
    if (active) return (await db.formTemplateVersion.create({ data: { ...version, templateId: active.id }, select: { id: true } })).id;
    const created = await db.formTemplate.create({
      data:   { specialtyId: specialty.id, name: FORM_NAME, versions: { create: version } },
      select: { versions: { select: { id: true } } },
    });
    return created.versions[0].id;
  } catch (error) {
    // Otra consulta la publicó a la vez
    if (!isDuplicate(error)) throw error;
    return (await find()).active?.versions[0]?.id ?? null;
  }
}

/**
 * - BASE: el de fábrica, sin cambios
 * - CUSTOM: lo modificó la clínica
 * - OFF: la clínica dejó de usarlo
 * - NONE: la especialidad no tiene
 */
export type FormStatus = 'BASE' | 'CUSTOM' | 'OFF' | 'NONE';

export const baseFormOf = (searchName: string): BaseForm | undefined => BASE_FORMS[searchName];

export interface TemplateState { isActive: boolean; versions: { version: number; baseVersion: number | null; definition: Prisma.JsonValue }[] }

/** El formulario con que se atendería hoy, sin escribir nada. `versions` trae la más reciente primero. */
export function describeForm(base: BaseForm | undefined, template: TemplateState | undefined): { status: FormStatus; version: number; definition: FormDefinition | null } {
  const latest = template?.versions[0];
  if (!latest) return { status: base ? 'BASE' : 'NONE', version: 0, definition: base?.definition ?? null };
  const behind = base !== undefined && latest.baseVersion !== null && latest.baseVersion < base.version;
  return {
    status:     !template.isActive ? 'OFF' : latest.baseVersion === null ? 'CUSTOM' : 'BASE',
    version:    latest.version,
    definition: behind ? base.definition : latest.definition as unknown as FormDefinition,
  };
}

/** Le pone a la consulta en borrador el formulario de su especialidad. Si ya tiene, conserva su versión. */
export async function attachForm(db: PrismaClient, encounterId: string): Promise<void> {
  const encounter = await db.encounter.findFirst({
    where:  { id: encounterId, status: 'DRAFT', form: { is: null } },
    select: { specialtyRecord: { select: { specialty: { select: { id: true, searchName: true } } } } },
  });
  if (!encounter) return;
  const formVersionId = await currentFormVersionId(db, encounter.specialtyRecord.specialty);
  if (!formVersionId) return;
  try {
    await db.formResponse.create({ data: { encounterId, formVersionId } });
  } catch (error) {
    if (!isDuplicate(error)) throw error;
  }
}

/** Valida los cambios con la versión de la consulta; 400 por campo (`form.<clave>`), como los demás formularios. */
export function parseFormChanges(definition: FormDefinition | null, changes: Record<string, unknown>) {
  const result = formChangesSchema(definition ?? { sections: [] }).safeParse(changes);
  if (result.success) return result.data;
  throw new BadRequestException({
    message: 'Validation failed',
    errors:  result.error.issues.map((issue) => ({ path: ['form', ...issue.path].join('.'), message: issue.message })),
  });
}

/** Aplica los cambios a la respuesta: `null` quita la clave. */
export function applyFormChanges(current: FormAnswers, changes: Record<string, unknown>): FormAnswers {
  return Object.fromEntries(Object.entries({ ...current, ...changes }).filter(([, value]) => value !== null && value !== undefined)) as FormAnswers;
}
