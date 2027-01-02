import type { Prisma, PrismaClient } from '@medicalos/db';
import { canRecord, isDentalSpecialty, supersedes } from '@medicalos/types';

const INCLUDE = { recordedBy: { select: { firstName: true, lastName: true } } } satisfies Prisma.DentalChartEntryInclude;
export type DentalEntryRow = Prisma.DentalChartEntryGetPayload<{ include: typeof INCLUDE }>;

export interface DentalEntryDto extends Pick<DentalEntryRow, 'id' | 'tooth' | 'surface' | 'condition' | 'status' | 'note' | 'recordedBy' | 'encounterId'> {
  recordedAt: string;
  /** Cuándo dejó de aplicar; `null` si sigue vigente */
  closedAt:   string | null;
  /** Lo reemplazó otro registro; `false` si se cerró a mano o sigue vigente */
  replaced:   boolean;
}

/** Odontograma como quedó en una consulta: el actual mientras es borrador, el de la firma después. */
export interface DentalChartDto {
  entries: DentalEntryDto[];
  /** Lo que dejó de aplicar en esta consulta */
  closed:  DentalEntryDto[];
}

export const toDentalEntry = ({ id, tooth, surface, condition, status, note, recordedBy, encounterId, recordedAt, closedAt, closedByEntryId }: DentalEntryRow): DentalEntryDto => ({
  id, tooth, surface, condition, status, note, recordedBy, encounterId,
  recordedAt: recordedAt.toISOString(), closedAt: closedAt?.toISOString() ?? null, replaced: closedByEntryId !== null,
});

/** Todo lo registrado del paciente, vigente y anterior, lo más reciente primero. */
export function findDentalEntries(db: PrismaClient, patientId: string): Promise<DentalEntryRow[]> {
  return db.dentalChartEntry.findMany({ where: { patientId }, include: INCLUDE, orderBy: [{ recordedAt: 'desc' }, { tooth: 'asc' }] });
}

/** `null` si la especialidad no es dental. */
export async function encounterDentalChart(
  db: PrismaClient,
  { id, signedAt, specialtyRecord: { patientId, specialty } }: { id: string; signedAt: Date | null; specialtyRecord: { patientId: string; specialty: { name: string } } },
): Promise<DentalChartDto | null> {
  if (!isDentalSpecialty(specialty.name)) return null;
  const rows = await db.dentalChartEntry.findMany({
    where: {
      patientId,
      // Lo de esta consulta cuenta aunque se guardara justo mientras se firmaba
      ...(signedAt ? { AND: [{ OR: [{ recordedAt: { lte: signedAt } }, { encounterId: id }] }] } : {}),
      OR: [{ closedAt: null }, { closedEncounterId: id }, ...(signedAt ? [{ closedAt: { gt: signedAt } }] : [])],
    },
    include: INCLUDE,
    orderBy: [{ tooth: 'asc' }, { recordedAt: 'asc' }],
  });
  const closedHere = (row: DentalEntryRow) => row.closedEncounterId === id;
  return { entries: rows.filter((row) => !closedHere(row)).map(toDentalEntry), closed: rows.filter(closedHere).map(toDentalEntry) };
}

export const REOPEN = { closedAt: null, closedEncounterId: null, closedByEntryId: null };

/**
 * Deshace lo que una consulta hizo en el odontograma: quita lo que registró y devuelve lo que había cerrado. Lo que otra
 * consulta ya cambió después se queda como está.
 */
export async function discardDentalEntries(tx: Prisma.TransactionClient, encounterId: string): Promise<void> {
  const [recorded, closed] = await Promise.all([
    tx.dentalChartEntry.findMany({ where: { encounterId }, select: { id: true, closedEncounterId: true } }),
    tx.dentalChartEntry.findMany({ where: { closedEncounterId: encounterId, encounterId: { not: encounterId } } }),
  ]);
  const removed = recorded.filter((entry) => !entry.closedEncounterId || entry.closedEncounterId === encounterId).map(({ id }) => id);
  if (removed.length > 0) {
    await tx.dentalChartEntry.updateMany({ where: { closedByEntryId: { in: removed } }, data: { closedByEntryId: null } });
    await tx.dentalChartEntry.deleteMany({ where: { id: { in: removed } } });
  }
  const candidates = closed.filter((entry) => !entry.closedByEntryId || removed.includes(entry.closedByEntryId));
  if (candidates.length === 0) return;
  const open = await tx.dentalChartEntry.findMany({ where: { patientId: candidates[0].patientId, closedAt: null } });
  const reopened = candidates.filter((entry) => {
    const current = open.filter(({ tooth }) => tooth === entry.tooth);
    return canRecord(entry, current) && !current.some((other) => supersedes(other, entry));
  });
  await tx.dentalChartEntry.updateMany({ where: { id: { in: reopened.map(({ id }) => id) } }, data: REOPEN });
}
