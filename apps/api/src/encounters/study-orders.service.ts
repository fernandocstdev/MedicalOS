import { Injectable, NotFoundException } from '@nestjs/common';
import type { PrismaClient, User } from '@medicalos/db';
import type { CancelDocumentInput, StudyResultInput } from '@medicalos/validations';
import { DocumentsService, type DocumentDto } from './documents.service';
import { viewerOf } from './encounter-access';
import { conflict, forbidden } from './encounters.service';
import { availableResults, orderedStudies, pendingStudies } from './study-orders';

type Actor = Pick<User, 'id' | 'role'>;

export interface PendingStudyOrderDto {
  id:       string;
  folio:    number;
  issuedAt: string;
  patient:  { id: string; firstName: string; lastName: string };
  encounterId: string;
  /** Los estudios que faltan */
  missing:  string[];
}

const PENDING_LIMIT = 100;

/** Seguimiento de las órdenes de estudios: qué resultados ya llegaron y cuáles se siguen esperando. */
@Injectable()
export class StudyOrdersService {
  constructor(private readonly documents: DocumentsService) {}

  /** Órdenes propias con algún estudio sin resultado, las más antiguas primero. */
  async pending(db: PrismaClient, user: Actor, patientId?: string): Promise<PendingStudyOrderDto[]> {
    const { provider } = await viewerOf(db, user);
    if (!provider) return [];
    const found = await db.$queryRaw<{ id: string }[]>`
      SELECT d.id
      FROM encounters e
      JOIN clinical_documents d ON d.encounter_id = e.id
      JOIN patient_specialty_records r ON r.id = e.specialty_record_id
      JOIN patients p ON p.id = r.patient_id
      WHERE e.provider_id = ${provider.id}::uuid AND d.type = 'STUDY_ORDER' AND d.cancelled_at IS NULL AND p.deleted_at IS NULL
        AND (${patientId ?? null}::uuid IS NULL OR p.id = ${patientId ?? null}::uuid)
        AND NOT EXISTS (SELECT 1 FROM study_order_closures c WHERE c.document_id = d.id)
        AND jsonb_array_length(d.content->'items') >
            (SELECT count(DISTINCT item) FROM patient_files f, unnest(f.study_items) item WHERE f.document_id = d.id AND f.removed_at IS NULL)
      ORDER BY d.issued_at, d.folio
      LIMIT ${PENDING_LIMIT}`;
    const rows = await db.clinicalDocument.findMany({
      where:   { id: { in: found.map(({ id }) => id) } },
      select:  {
        id: true, folio: true, issuedAt: true, content: true, encounterId: true,
        files:     { where: { removedAt: null }, select: { studyItems: true } },
        encounter: { select: { specialtyRecord: { select: { patient: { select: { id: true, firstName: true, lastName: true } } } } } },
      },
      orderBy: [{ issuedAt: 'asc' }, { folio: 'asc' }],
    });
    return rows.map(({ id, folio, issuedAt, encounterId, encounter, ...order }) => ({
      id, folio, encounterId, issuedAt: issuedAt.toISOString(), patient: encounter.specialtyRecord.patient, missing: pendingStudies(order),
    }));
  }

  /**
   * Liga un resultado a su orden y dice cuáles estudios trae; repetirlo los corrige. Sirve uno del mismo apartado aunque
   * se haya subido en otra consulta (suele llegar a la siguiente), o uno de la ficha, que pasa a la consulta de la orden.
   */
  async addResult(db: PrismaClient, user: Actor, id: string, { fileId, items }: StudyResultInput): Promise<DocumentDto> {
    const row = await this.loadOrder(db, user, id);
    if (row.cancelledAt) throw conflict('ALREADY_CANCELLED', 'The document is already cancelled');
    if (items.some((item) => item >= orderedStudies(row.content).length)) throw conflict('UNKNOWN_STUDY', 'The order has no such study');
    const available = [availableResults(row.encounter), { id: fileId, OR: [{ documentId: null }, { documentId: id }] }];
    const data = { documentId: id, studyItems: [...new Set(items)].sort((x, y) => x - y) };
    const link = (where: { encounterId: null } | { encounterId: { not: null } }, extra = {}) =>
      db.patientFile.updateMany({ where: { AND: available, ...where }, data: { ...data, ...extra } });
    const linked = (await link({ encounterId: { not: null } })).count + (await link({ encounterId: null }, { encounterId: row.encounterId })).count;
    if (linked === 0) throw conflict('FILE_NOT_AVAILABLE', 'The file cannot be linked to this document');
    return this.documents.get(db, user, id);
  }

  /** Lo desliga de la orden, p. ej. si era de otra; el archivo se queda en su consulta. */
  async removeResult(db: PrismaClient, user: Actor, id: string, fileId: string): Promise<DocumentDto> {
    await this.loadOrder(db, user, id);
    const { count } = await db.patientFile.updateMany({ where: { id: fileId, documentId: id, removedAt: null }, data: { documentId: null, studyItems: [] } });
    if (count === 0) throw new NotFoundException('Result not found');
    return this.documents.get(db, user, id);
  }

  /** Deja de esperar lo que falta, p. ej. si el paciente no se hizo el estudio. La orden sigue siendo válida. */
  async close(db: PrismaClient, user: Actor, id: string, { reason }: CancelDocumentInput): Promise<DocumentDto> {
    const row = await this.loadOrder(db, user, id);
    if (row.cancelledAt) throw conflict('ALREADY_CANCELLED', 'The document is already cancelled');
    if (row.closure || pendingStudies(row).length === 0) throw conflict('NOTHING_PENDING', 'The order is not waiting for results');
    // Si alguien la cerró mientras tanto, queda lo que escribió primero
    await db.studyOrderClosure.createMany({ data: { documentId: id, reason, closedById: user.id }, skipDuplicates: true });
    return this.documents.get(db, user, id);
  }

  async reopen(db: PrismaClient, user: Actor, id: string): Promise<DocumentDto> {
    await this.loadOrder(db, user, id);
    await db.studyOrderClosure.deleteMany({ where: { documentId: id } });
    return this.documents.get(db, user, id);
  }

  private async loadOrder(db: PrismaClient, user: Actor, id: string) {
    const { row, canManage } = await this.documents.load(db, user, id);
    if (row.type !== 'STUDY_ORDER') throw conflict('NOT_STUDY_ORDER', 'Only study orders have results');
    if (!canManage) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only its specialty providers can follow up the order');
    return row;
  }
}
