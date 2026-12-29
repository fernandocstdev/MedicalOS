import type { Prisma } from '@medicalos/db';
import { STUDY_RESULT_CATEGORIES } from '@medicalos/types';

/** Los estudios de una orden, como se pidieron. Un resultado los señala por su lugar: la orden emitida ya no cambia. */
export const orderedStudies = (content: Prisma.JsonValue) => (content as { items: { name: string }[] }).items.map(({ name }) => name);

/** Los que aún no trae ningún resultado vigente. */
export function pendingStudies({ content, files }: { content: Prisma.JsonValue; files: { studyItems: number[] }[] }): string[] {
  const received = new Set(files.flatMap(({ studyItems }) => studyItems));
  return orderedStudies(content).filter((_, index) => !received.has(index));
}

/** Resultados que pueden ser de una orden: del mismo paciente, solo en la ficha o en una consulta del mismo apartado. */
export const availableResults = (encounter: { specialtyRecordId: string; specialtyRecord: { patient: { id: string } } }) => ({
  patientId: encounter.specialtyRecord.patient.id, category: { in: [...STUDY_RESULT_CATEGORIES] }, removedAt: null,
  OR: [{ encounterId: null }, { encounter: { specialtyRecordId: encounter.specialtyRecordId } }],
}) satisfies Prisma.PatientFileWhereInput;
