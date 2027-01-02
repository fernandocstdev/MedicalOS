import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient, type Tenant, type User } from '@medicalos/db';
import { STUDY_RESULT_CATEGORIES } from '@medicalos/types';
import type { CancelDocumentInput, IssueDocumentInput } from '@medicalos/validations';
import { resolveBranch } from '../branches/resolve-branch';
import { buildLetterhead, readLetterhead, type LetterheadDto } from '../common/letterhead';
import { StorageService } from '../storage/storage.service';
import { readableConfidentiality, viewerOf } from './encounter-access';
import { accessTo, canAmend, ENCOUNTER_INCLUDE, type EncounterDetailRow, type EncounterDto, type EncounterNoteDto } from './encounter-dto';
import { conflict, EncountersService, forbidden } from './encounters.service';
import { availableResults, orderedStudies, pendingStudies } from './study-orders';

const NAME = { select: { firstName: true, lastName: true } } as const;
const INCLUDE = {
  encounter:   { include: ENCOUNTER_INCLUDE },
  cancelledBy: NAME,
  files:       { where: { removedAt: null }, select: { id: true, name: true, createdAt: true, studyItems: true, uploadedBy: NAME }, orderBy: { createdAt: 'asc' } },
  closure:     { select: { reason: true, closedAt: true, closedBy: NAME } },
} satisfies Prisma.ClinicalDocumentInclude;
type DocumentRow = Prisma.ClinicalDocumentGetPayload<{ include: typeof INCLUDE }>;
type Actor = Pick<User, 'id' | 'role'>;

export interface DocumentSummaryDto {
  id:          string;
  encounterId: string;
  type:        DocumentRow['type'];
  /** Título propio; solo los consentimientos */
  title:       string | null;
  /** Solo en consentimientos vigentes: si ya se le ligó el archivo firmado */
  signature:   'PENDING' | 'SIGNED' | null;
  /** Solo en órdenes de estudios vigentes: cuántos se pidieron, cuántos siguen sin resultado y si ya no se esperan */
  studies:     { total: number; missing: number; closed: boolean } | null;
  folio:       number;
  issuedAt:    string;
  provider:    { firstName: string; lastName: string };
  cancelledAt: string | null;
}

/** Resultados de una orden de estudios. */
export interface StudyFollowUpDto {
  /** `items`: estudios que trae, por su lugar en la orden */
  results:    { id: string; name: string; createdAt: string; uploadedBy: { firstName: string; lastName: string }; items: number[] }[];
  closure:    { reason: string; closedAt: string; closedBy: { firstName: string; lastName: string } } | null;
  /** Archivos ya subidos que se pueden ligar; solo si puede editar */
  candidates: { id: string; name: string }[];
  canEdit:    boolean;
}

export interface DocumentDto extends DocumentSummaryDto {
  patientId:    string;
  content:      Prisma.JsonValue;
  letterhead:   LetterheadDto;
  cancelReason: string | null;
  cancelledBy:  { firstName: string; lastName: string } | null;
  canCancel:    boolean;
  /** Versión firmada de un consentimiento */
  signedFile:   { id: string; name: string; createdAt: string; uploadedBy: { firstName: string; lastName: string } } | null;
  /** Quien pregunta puede ligar el archivo firmado */
  canSetSignedFile: boolean;
  /** Solo en órdenes de estudios */
  followUp:     StudyFollowUpDto | null;
}

/** Una consulta firmada, tal como se imprime. */
export type EncounterSheetDto = EncounterDto & { letterhead: LetterheadDto };

/** De dónde sale el borrador de un resumen clínico: las consultas del mismo apartado, la más reciente primero. */
export interface SummarySourceDto {
  /** Cuántas hay; `encounters` trae solo las más recientes */
  total:      number;
  encounters: {
    id:        string;
    date:      string;
    note:      EncounterNoteDto;
    /** Recetas y órdenes de estudios vigentes */
    documents: { type: DocumentRow['type']; folio: number; issuedAt: string; content: Prisma.JsonValue }[];
    /** Resultados e imágenes de diagnóstico: solo su nombre */
    studies:   { name: string; createdAt: string }[];
  }[];
}

/** Consultas de las que se parte para un resumen. */
const SUMMARY_LIMIT = 20;

/** Recetas, órdenes, constancias, consentimientos y resúmenes. Los lee quien puede leer completa la consulta de la que salen. */
@Injectable()
export class DocumentsService {
  constructor(private readonly encounters: EncountersService, private readonly storage: StorageService) {}

  async listByEncounter(db: PrismaClient, user: Actor, encounterId: string): Promise<DocumentSummaryDto[]> {
    const { viewer, row } = await this.encounters.load(db, user, encounterId);
    if (accessTo(viewer, row) !== 'FULL') throw forbidden('CONFIDENTIAL', 'No access to this encounter');
    return (await this.find(db, { encounterId })).map(toSummary);
  }

  /** Documentos del paciente, los más recientes primero, sin los de consultas que no puede leer. */
  async listByPatient(db: PrismaClient, user: Actor, patientId: string): Promise<DocumentSummaryDto[]> {
    const patient = await db.patient.findFirst({ where: { id: patientId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
    const [viewer, rows] = await Promise.all([viewerOf(db, user), this.find(db, { encounter: { specialtyRecord: { patientId } } })]);
    return rows.filter((row) => accessTo(viewer, row.encounter) === 'FULL').map(toSummary);
  }

  async get(db: PrismaClient, user: Actor, id: string): Promise<DocumentDto> {
    const { row, canCancel } = await this.load(db, user, id);
    const signed = row.type === 'CONSENT' ? row.files[0] : undefined;
    return {
      ...toSummary(row),
      patientId:    row.encounter.specialtyRecord.patient.id,
      content:      row.content,
      letterhead:   await readLetterhead(this.storage, row.letterhead),
      cancelReason: row.cancelReason,
      cancelledBy:  row.cancelledBy,
      canCancel,
      signedFile:       signed ? { id: signed.id, name: signed.name, createdAt: signed.createdAt.toISOString(), uploadedBy: signed.uploadedBy } : null,
      canSetSignedFile: canCancel && row.type === 'CONSENT',
      followUp:         row.type === 'STUDY_ORDER' ? await this.followUp(db, row, canCancel) : null,
    };
  }

  private async followUp(db: PrismaClient, row: DocumentRow, canEdit: boolean): Promise<StudyFollowUpDto> {
    const candidates = canEdit
      ? await db.patientFile.findMany({ where: { AND: [availableResults(row.encounter)], documentId: null }, select: { id: true, name: true }, orderBy: { createdAt: 'desc' }, take: 50 })
      : [];
    return {
      canEdit, candidates,
      results: row.files.map(({ studyItems, createdAt, ...file }) => ({ ...file, createdAt: createdAt.toISOString(), items: studyItems })),
      closure: row.closure && { ...row.closure, closedAt: row.closure.closedAt.toISOString() },
    };
  }

  /** Emite un documento; solo quien atiende la consulta. Se puede antes o después de firmarla. */
  async issue(db: PrismaClient, tenant: Pick<Tenant, 'name' | 'logoKey'>, user: Actor, encounterId: string, input: IssueDocumentInput): Promise<DocumentDto> {
    const { viewer, row } = await this.encounters.load(db, user, encounterId);
    if (viewer.provider?.id !== row.providerId) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only the treating provider can issue documents');
    if (row.status === 'CANCELLED') throw conflict('ENCOUNTER_CANCELLED', 'The encounter was cancelled');
    const letterhead = await this.letterheadOf(db, tenant, row, input.branchId);
    const { id } = await db.clinicalDocument.create({
      data: { encounterId, type: input.type, issuedById: user.id, content: input.content as Prisma.InputJsonValue, letterhead },
      select: { id: true },
    });
    return this.get(db, user, id);
  }

  /** Hoja de una consulta firmada. No se guarda: la nota ya no cambia y las adendas llevan su fecha. */
  async sheet(db: PrismaClient, tenant: Pick<Tenant, 'name' | 'logoKey'>, user: Actor, encounterId: string, branchId?: string): Promise<EncounterSheetDto> {
    const { viewer, row } = await this.encounters.load(db, user, encounterId);
    if (accessTo(viewer, row) !== 'FULL') throw forbidden('CONFIDENTIAL', 'No access to this encounter');
    if (row.status !== 'SIGNED') throw conflict('NOT_SIGNED', 'Only a signed encounter can be printed');
    const [encounter, letterhead] = await Promise.all([this.encounters.get(db, user, encounterId), this.letterheadOf(db, tenant, row, branchId)]);
    return { ...encounter, letterhead: await readLetterhead(this.storage, letterhead as Prisma.JsonObject) };
  }

  /** Esta consulta y las firmadas del mismo apartado que puede leer. Solo para quien puede emitir el resumen. */
  async summarySource(db: PrismaClient, user: Actor, encounterId: string): Promise<SummarySourceDto> {
    const { viewer, row } = await this.encounters.load(db, user, encounterId);
    if (viewer.provider?.id !== row.providerId) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only the treating provider can issue documents');
    const where: Prisma.EncounterWhereInput = {
      AND: [readableConfidentiality(viewer)],
      specialtyRecordId: row.specialtyRecordId, startedAt: { not: null }, OR: [{ id: encounterId }, { status: 'SIGNED' }],
    };
    const [total, rows] = await Promise.all([
      db.encounter.count({ where }),
      db.encounter.findMany({
        where, orderBy: { startedAt: 'desc' }, take: SUMMARY_LIMIT,
        select: {
          id: true, startedAt: true, reason: true, currentIllness: true, physicalExam: true, prognosis: true, plan: true,
          diagnoses: { select: { cie10Code: true, description: true, isPrimary: true }, orderBy: { position: 'asc' } },
          documents: {
            where: { type: { in: ['PRESCRIPTION', 'STUDY_ORDER'] }, cancelledAt: null },
            select: { type: true, folio: true, issuedAt: true, content: true }, orderBy: { issuedAt: 'asc' },
          },
          files: { where: { category: { in: [...STUDY_RESULT_CATEGORIES] }, removedAt: null }, select: { name: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
        },
      }),
    ]);
    return {
      total,
      encounters: rows.map(({ id, startedAt, documents, files, ...note }) => ({
        id, date: startedAt!.toISOString(), note,
        documents: documents.map((item) => ({ ...item, issuedAt: item.issuedAt.toISOString() })),
        studies:   files.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
      })),
    };
  }

  private async letterheadOf(db: PrismaClient, tenant: Pick<Tenant, 'name' | 'logoKey'>, row: EncounterDetailRow, branchId?: string) {
    const [provider, branch] = await Promise.all([
      db.provider.findUniqueOrThrow({ where: { id: row.providerId }, include: { user: NAME } }),
      resolveBranch(db, branchId ?? row.branchId),
    ]);
    return buildLetterhead({ tenant, branch, provider, patient: row.specialtyRecord.patient });
  }

  /** Cancela un documento emitido por error; queda en el historial. Los resultados de una orden se sueltan: sirven para la que la reemplace. */
  async cancel(db: PrismaClient, user: Actor, id: string, input: CancelDocumentInput, now = new Date()): Promise<DocumentDto> {
    const { canCancel, row } = await this.load(db, user, id);
    if (row.cancelledAt) throw conflict('ALREADY_CANCELLED', 'The document is already cancelled');
    if (!canCancel) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only its specialty providers can cancel it');
    const { count } = await db.clinicalDocument.updateMany({
      where: { id, cancelledAt: null }, data: { cancelledAt: now, cancelledById: user.id, cancelReason: input.reason },
    });
    if (count === 0) throw conflict('ALREADY_CANCELLED', 'The document is already cancelled');
    if (row.type === 'STUDY_ORDER') await db.patientFile.updateMany({ where: { documentId: id }, data: { documentId: null, studyItems: [] } });
    return this.get(db, user, id);
  }

  /**
   * Liga la versión firmada de un consentimiento: un archivo del mismo paciente, de esa consulta o solo de la ficha
   * (p. ej. el que escaneó recepción), que pasa a la consulta. Si ya tenía otro, lo sustituye y el anterior se conserva.
   */
  async setSignedFile(db: PrismaClient, user: Actor, id: string, fileId: string): Promise<DocumentDto> {
    const { canCancel, row } = await this.load(db, user, id);
    if (row.type !== 'CONSENT') throw conflict('NOT_CONSENT', 'Only consents have a signed file');
    if (row.cancelledAt) throw conflict('ALREADY_CANCELLED', 'The document is already cancelled');
    if (!canCancel) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only its specialty providers can link the signed file');
    const { encounterId } = row;
    try {
      await db.$transaction(async (tx) => {
        await tx.patientFile.updateMany({ where: { documentId: id, removedAt: null, id: { not: fileId } }, data: { documentId: null } });
        const { count } = await tx.patientFile.updateMany({
          where: {
            id: fileId, patientId: row.encounter.specialtyRecord.patient.id, category: 'CONSENT', removedAt: null,
            AND: [{ OR: [{ encounterId: null }, { encounterId }] }, { OR: [{ documentId: null }, { documentId: id }] }],
          },
          data: { documentId: id, encounterId },
        });
        if (count === 0) throw conflict('FILE_NOT_AVAILABLE', 'The file cannot be linked to this document');
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw conflict('FILE_NOT_AVAILABLE', 'Another file was just linked');
      throw error;
    }
    return this.get(db, user, id);
  }

  private find(db: PrismaClient, where: Prisma.ClinicalDocumentWhereInput) {
    return db.clinicalDocument.findMany({ where, include: INCLUDE, orderBy: { issuedAt: 'desc' }, take: 100 });
  }

  async load(db: PrismaClient, user: Actor, id: string) {
    const [viewer, row] = await Promise.all([
      viewerOf(db, user),
      db.clinicalDocument.findFirst({ where: { id, encounter: { specialtyRecord: { patient: { deletedAt: null } } } }, include: INCLUDE }),
    ]);
    if (!row) throw new NotFoundException('Document not found');
    if (accessTo(viewer, row.encounter) !== 'FULL') throw forbidden('CONFIDENTIAL', 'No access to this encounter');
    const canManage = canAmend(viewer, row.encounter);
    return { row, canManage, canCancel: !row.cancelledAt && canManage };
  }
}

function toSummary(row: DocumentRow): DocumentSummaryDto {
  const consent = row.type === 'CONSENT';
  return {
    id: row.id, encounterId: row.encounterId, type: row.type, folio: row.folio, issuedAt: row.issuedAt.toISOString(),
    provider: row.encounter.provider.user, cancelledAt: row.cancelledAt?.toISOString() ?? null,
    title:     consent ? (row.content as { title: string }).title : null,
    signature: !consent || row.cancelledAt ? null : row.files.length > 0 ? 'SIGNED' : 'PENDING',
    studies:   row.type !== 'STUDY_ORDER' || row.cancelledAt ? null : { total: orderedStudies(row.content).length, missing: pendingStudies(row).length, closed: row.closure !== null },
  };
}
