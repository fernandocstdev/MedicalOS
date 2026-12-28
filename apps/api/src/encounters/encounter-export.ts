import type { PrismaClient, User } from '@medicalos/db';
import { viewerOf } from './encounter-access';
import { accessTo, ENCOUNTER_DETAIL_INCLUDE, toDetail, toSummary, type EncounterDto, type EncounterSummaryDto } from './encounter-dto';

export interface DocumentExportDto { type: string; folio: number; issuedAt: string; cancelledAt: string | null; content: unknown }

/** Consulta en la copia ARCO. Sin `detail`: es de una especialidad confidencial que quien exporta no puede leer. */
export interface EncounterExportDto extends Pick<EncounterSummaryDto, 'date' | 'status' | 'specialty' | 'provider'> {
  detail: (Pick<EncounterDto, 'note' | 'form' | 'vitalSigns' | 'addenda' | 'signedAt'> & { documents: DocumentExportDto[] }) | null;
}

/** Consultas del paciente para el derecho de acceso (ARCO), las más recientes primero. */
export async function exportEncounters(db: PrismaClient, patientId: string, user: Pick<User, 'id' | 'role'>): Promise<EncounterExportDto[]> {
  const [viewer, rows, documents] = await Promise.all([
    viewerOf(db, user),
    db.encounter.findMany({ where: { specialtyRecord: { patientId } }, include: ENCOUNTER_DETAIL_INCLUDE, orderBy: { createdAt: 'desc' } }),
    db.clinicalDocument.findMany({ where: { encounter: { specialtyRecord: { patientId } } }, orderBy: { issuedAt: 'asc' } }),
  ]);
  return rows.map((row) => {
    const { date, status, specialty, provider } = toSummary(viewer, row);
    if (accessTo(viewer, row) !== 'FULL') return { date, status, specialty, provider, detail: null };
    const { note, form, vitalSigns, addenda, signedAt } = toDetail(viewer, row);
    return { date, status, specialty, provider, detail: {
      note, form, vitalSigns, addenda, signedAt,
      documents: documents.filter((item) => item.encounterId === row.id).map(({ type, folio, issuedAt, cancelledAt, content }) => ({
        type, folio, issuedAt: issuedAt.toISOString(), cancelledAt: cancelledAt?.toISOString() ?? null, content,
      })),
    } };
  });
}
