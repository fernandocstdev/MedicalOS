import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient, type Tenant, type User } from '@medicalos/db';
import type { CancelDocumentInput, IssueDocumentInput } from '@medicalos/validations';
import { resolveBranch } from '../branches/resolve-branch';
import { buildLetterhead, readLetterhead, type LetterheadDto } from '../common/letterhead';
import { StorageService } from '../storage/storage.service';
import { viewerOf } from './encounter-access';
import { accessTo, canAmend, ENCOUNTER_INCLUDE } from './encounter-dto';
import { conflict, EncountersService, forbidden } from './encounters.service';

const NAME = { select: { firstName: true, lastName: true } } as const;
const INCLUDE = {
  encounter:   { include: ENCOUNTER_INCLUDE },
  cancelledBy: NAME,
  signedFiles: { where: { removedAt: null }, select: { id: true, name: true, createdAt: true, uploadedBy: NAME } },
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
  folio:       number;
  issuedAt:    string;
  provider:    { firstName: string; lastName: string };
  cancelledAt: string | null;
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
}

/** Recetas, órdenes, constancias y consentimientos. Los lee quien puede leer completa la consulta de la que salen. */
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
    const signed = row.signedFiles[0];
    return {
      ...toSummary(row),
      patientId:    row.encounter.specialtyRecord.patient.id,
      content:      row.content,
      letterhead:   await readLetterhead(this.storage, row.letterhead),
      cancelReason: row.cancelReason,
      cancelledBy:  row.cancelledBy,
      canCancel,
      signedFile:       signed ? { ...signed, createdAt: signed.createdAt.toISOString() } : null,
      canSetSignedFile: canCancel && row.type === 'CONSENT',
    };
  }

  /** Emite un documento; solo quien atiende la consulta. Se puede antes o después de firmarla. */
  async issue(db: PrismaClient, tenant: Pick<Tenant, 'name' | 'logoKey'>, user: Actor, encounterId: string, input: IssueDocumentInput): Promise<DocumentDto> {
    const { viewer, row } = await this.encounters.load(db, user, encounterId);
    if (viewer.provider?.id !== row.providerId) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only the treating provider can issue documents');
    const [provider, branch] = await Promise.all([
      db.provider.findUniqueOrThrow({ where: { id: row.providerId }, include: { user: NAME } }),
      resolveBranch(db, input.branchId ?? row.branchId),
    ]);
    const { id } = await db.clinicalDocument.create({
      data: {
        encounterId, type: input.type, issuedById: user.id,
        content: input.content as Prisma.InputJsonValue, letterhead: buildLetterhead({ tenant, branch, provider, patient: row.specialtyRecord.patient }),
      },
      select: { id: true },
    });
    return this.get(db, user, id);
  }

  /** Cancela un documento emitido por error; queda en el historial. */
  async cancel(db: PrismaClient, user: Actor, id: string, input: CancelDocumentInput, now = new Date()): Promise<DocumentDto> {
    const { canCancel, row } = await this.load(db, user, id);
    if (row.cancelledAt) throw conflict('ALREADY_CANCELLED', 'The document is already cancelled');
    if (!canCancel) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only its specialty providers can cancel it');
    const { count } = await db.clinicalDocument.updateMany({
      where: { id, cancelledAt: null }, data: { cancelledAt: now, cancelledById: user.id, cancelReason: input.reason },
    });
    if (count === 0) throw conflict('ALREADY_CANCELLED', 'The document is already cancelled');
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

  private async load(db: PrismaClient, user: Actor, id: string) {
    const [viewer, row] = await Promise.all([
      viewerOf(db, user),
      db.clinicalDocument.findFirst({ where: { id, encounter: { specialtyRecord: { patient: { deletedAt: null } } } }, include: INCLUDE }),
    ]);
    if (!row) throw new NotFoundException('Document not found');
    if (accessTo(viewer, row.encounter) !== 'FULL') throw forbidden('CONFIDENTIAL', 'No access to this encounter');
    return { row, canCancel: !row.cancelledAt && canAmend(viewer, row.encounter) };
  }
}

function toSummary(row: DocumentRow): DocumentSummaryDto {
  const consent = row.type === 'CONSENT';
  return {
    id: row.id, encounterId: row.encounterId, type: row.type, folio: row.folio, issuedAt: row.issuedAt.toISOString(),
    provider: row.encounter.provider.user, cancelledAt: row.cancelledAt?.toISOString() ?? null,
    title:     consent ? (row.content as { title: string }).title : null,
    signature: !consent || row.cancelledAt ? null : row.signedFiles.length > 0 ? 'SIGNED' : 'PENDING',
  };
}
