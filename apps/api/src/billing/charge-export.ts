import type { PrismaClient } from '@medicalos/db';
import { cents, pesos } from './money';

export interface ChargeExportDto { folio: number; createdAt: string; concept: string; total: string; paid: string; cancelled: boolean }

/** Cobros del paciente para el derecho de acceso (ARCO), los más recientes primero. */
export async function exportCharges(db: PrismaClient, patientId: string): Promise<ChargeExportDto[]> {
  const rows = await db.charge.findMany({ where: { patientId }, include: { items: { orderBy: { position: 'asc' } } }, orderBy: { createdAt: 'desc' } });
  return rows.map((row) => ({
    folio: row.folio, createdAt: row.createdAt.toISOString(), concept: row.items.map((item) => item.description).join(', '),
    total: pesos(cents(row.total)), paid: pesos(cents(row.paid)), cancelled: row.cancelledAt !== null,
  }));
}
