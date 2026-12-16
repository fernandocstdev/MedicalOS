import { Injectable, NotFoundException } from '@nestjs/common';
import type { PrismaClient } from '@medicalos/db';

type PersonName = { firstName: string; lastName: string } | null;
type Value = string | number | boolean | null;

/** Una acción sobre la ficha, tomada de la bitácora: quién, cuándo y qué campos. Nunca valores (ADR 0004). */
export interface PatientChangeDto {
  id:     string;
  at:     string;
  by:     PersonName;
  action: string;
  fields: string[];
}

/** Qué cambió en los antecedentes respecto a la versión anterior, con el contenido. */
export interface HistoryVersionDto {
  id:      string;
  at:      string;
  by:      PersonName;
  /** Primera versión guardada: todo lo que traía aparece como nuevo */
  initial: boolean;
  changes: { field: string; before: Value; after: Value }[];
}

export interface PatientChangesDto {
  changes:         PatientChangeDto[];
  historyVersions: HistoryVersionDto[];
}

/** Cuántos se devuelven de cada lista; los más recientes. */
const LIMIT = 100;
const NAME = { select: { firstName: true, lastName: true } } as const;

const camel = (column: string) => column.replace(/_(\w)/g, (_match, letter: string) => letter.toUpperCase());
/** Una casilla sin marcar es lo mismo que un dato sin capturar. */
const valueOf = (value: unknown): Value => (value === undefined || value === false ? null : value as Value);

function diff(before: Record<string, unknown>, after: Record<string, unknown>): HistoryVersionDto['changes'] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .map((column) => ({ field: camel(column), before: valueOf(before[column]), after: valueOf(after[column]) }))
    .filter((change) => change.before !== change.after);
}

/** Versiones de los antecedentes, la más reciente primero. Sin `limit`, todas (derecho de acceso ARCO). */
export async function readHistoryVersions(db: PrismaClient, patientId: string, limit?: number): Promise<HistoryVersionDto[]> {
  const rows = await db.patientHistoryVersion.findMany({
    where: { patientId }, include: { createdBy: NAME }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    // Una de más, para comparar la última que se muestra
    ...(limit ? { take: limit + 1 } : {}),
  });
  return rows.slice(0, limit).map((row, index) => {
    const previous = rows[index + 1];
    return {
      id: row.id, at: row.createdAt.toISOString(), by: row.createdBy, initial: !previous,
      changes: diff((previous?.data ?? {}) as Record<string, unknown>, row.data as Record<string, unknown>),
    };
  });
}

/** Historial de cambios de la ficha: la bitácora del paciente (sin lecturas) y las versiones de sus antecedentes. */
@Injectable()
export class PatientChangesService {
  async get(db: PrismaClient, patientId: string): Promise<PatientChangesDto> {
    const patient = await db.patient.findFirst({ where: { id: patientId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
    const [logs, historyVersions] = await Promise.all([
      db.auditLog.findMany({
        where: { entityType: 'Patient', entityId: patientId, NOT: [{ action: { endsWith: '.read' } }, { action: 'patient.export' }] },
        include: { user: NAME }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: LIMIT,
      }),
      readHistoryVersions(db, patientId, LIMIT),
    ]);
    return {
      changes: logs.map((log) => ({
        id: log.id, at: log.createdAt.toISOString(), by: log.user, action: log.action,
        fields: (log.changes as { fields?: string[] } | null)?.fields ?? [],
      })),
      historyVersions,
    };
  }
}
