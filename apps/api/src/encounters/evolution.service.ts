import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, PrismaClient, User } from '@medicalos/db';
import { ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { VITAL_NAMES, type FormAnswers, type FormDefinition, type VitalName } from '@medicalos/validations';
import { readableConfidentiality, viewerOf } from './encounter-access';
import { NOT_CANCELLED } from './encounter-dto';

/** Tomas y formularios que se leen: los más recientes. */
const LIMIT = 500;
/** Cuentan sesiones, no miden al paciente. */
const NOT_MEASURES = ['session_number', 'sessions_planned'];

/** Una toma de signos vitales */
export type VitalsPointDto = Record<VitalName, number | null> & { at: string; encounterId: string };

export interface FormMeasureDto {
  key:    string;
  /** Como en la versión más reciente que se usó con el paciente */
  label:  string;
  unit:   string | null;
  /** Extremos de una escala, p. ej. dolor de 0 a 10; `null` en los demás números */
  scale:  { min: number; max: number } | null;
  points: { at: string; encounterId: string; value: number }[];
}

export interface EvolutionDto {
  /** De la más antigua a la más reciente, como todos los puntos */
  vitals: VitalsPointDto[];
  /** Números y escalas del formulario de cada especialidad */
  forms:  { specialty: { id: string; name: string; confidential: boolean }; measures: FormMeasureDto[] }[];
}

const FORM_SELECT = {
  data: true, formVersionId: true,
  encounter: { select: {
    id: true, startedAt: true, createdAt: true,
    specialtyRecord: { select: { specialty: { select: { id: true, name: true, confidential: true } } } },
  } },
} satisfies Prisma.FormResponseSelect;

/**
 * Lo que se midió al paciente a lo largo de sus consultas. Cada quien ve lo mismo que en ellas (`encounterAccess`):
 * los signos vitales sin las confidenciales ajenas, y los formularios solo quien lee la nota.
 */
@Injectable()
export class EvolutionService {
  async get(db: PrismaClient, user: Pick<User, 'id' | 'role'>, patientId: string): Promise<EvolutionDto> {
    const patient = await db.patient.findFirst({ where: { id: patientId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
    const encounter: Prisma.EncounterWhereInput = { ...NOT_CANCELLED, specialtyRecord: { patientId }, ...readableConfidentiality(await viewerOf(db, user)) };

    const [vitals, responses] = await Promise.all([
      db.vitalSigns.findMany({ where: { encounter }, orderBy: { measuredAt: 'desc' }, take: LIMIT }),
      hasRole(user.role, ENCOUNTER_WRITE_ROLES)
        ? db.formResponse.findMany({ where: { encounter }, select: FORM_SELECT, orderBy: { encounter: { createdAt: 'desc' } }, take: LIMIT })
        : [],
    ]);
    // Aparte: la definición pesa y casi todas las respuestas comparten versión
    const versions = await db.formTemplateVersion.findMany({
      where: { id: { in: [...new Set(responses.map(({ formVersionId }) => formVersionId))] } }, select: { id: true, definition: true },
    });

    return {
      vitals: vitals.reverse().map((row) => ({
        ...(Object.fromEntries(VITAL_NAMES.map((name) => [name, row[name] === null ? null : Number(row[name])])) as Record<VitalName, number | null>),
        at: row.measuredAt.toISOString(), encounterId: row.encounterId,
      })),
      forms: measuresOf(responses, new Map(versions.map(({ id, definition }) => [id, definition as unknown as FormDefinition]))),
    };
  }
}

type FormRow = Prisma.FormResponseGetPayload<{ select: typeof FORM_SELECT }>;

/** Junta por especialidad y clave: la clave conserva tipo, unidad y escala en todas las versiones (ADR 0007). */
function measuresOf(rows: FormRow[], definitions: Map<string, FormDefinition>): EvolutionDto['forms'] {
  const dateOf = ({ encounter }: FormRow) => encounter.startedAt ?? encounter.createdAt;
  const groups = new Map<string, { specialty: EvolutionDto['forms'][number]['specialty']; measures: Map<string, FormMeasureDto> }>();

  // De la más reciente a la más antigua: la etiqueta y el orden son los de la versión más nueva
  for (const row of [...rows].sort((a, b) => dateOf(b).getTime() - dateOf(a).getTime())) {
    const { specialty } = row.encounter.specialtyRecord;
    const group = groups.get(specialty.id) ?? { specialty, measures: new Map<string, FormMeasureDto>() };
    groups.set(specialty.id, group);
    for (const field of definitions.get(row.formVersionId)?.sections.flatMap(({ fields }) => fields) ?? []) {
      if ((field.type !== 'number' && field.type !== 'scale') || NOT_MEASURES.includes(field.key)) continue;
      const measure = group.measures.get(field.key) ?? {
        key: field.key, label: field.label,
        unit:   field.type === 'number' ? field.unit ?? null : null,
        scale:  field.type === 'scale' ? { min: field.min, max: field.max } : null,
        points: [],
      };
      group.measures.set(field.key, measure);
      const value = (row.data as FormAnswers)[field.key];
      if (typeof value === 'number') measure.points.unshift({ at: dateOf(row).toISOString(), encounterId: row.encounter.id, value });
    }
  }
  return [...groups.values()]
    .map(({ specialty, measures }) => ({ specialty, measures: [...measures.values()].filter(({ points }) => points.length > 0) }))
    .filter(({ measures }) => measures.length > 0)
    .sort((a, b) => a.specialty.name.localeCompare(b.specialty.name, 'es'));
}
