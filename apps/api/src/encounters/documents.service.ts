import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient, type Tenant, type User } from '@medicalos/db';
import type { CancelDocumentInput, IssueDocumentInput } from '@medicalos/validations';
import { resolveBranch } from '../branches/resolve-branch';
import { StorageService } from '../storage/storage.service';
import { viewerOf } from './encounter-access';
import { accessTo, canAmend, ENCOUNTER_INCLUDE } from './encounter-dto';
import { conflict, EncountersService, forbidden } from './encounters.service';

const NAME = { select: { firstName: true, lastName: true } } as const;
const INCLUDE = { encounter: { include: ENCOUNTER_INCLUDE }, cancelledBy: NAME } satisfies Prisma.ClinicalDocumentInclude;
type DocumentRow = Prisma.ClinicalDocumentGetPayload<{ include: typeof INCLUDE }>;
type Actor = Pick<User, 'id' | 'role'>;

/** Lo que se imprime alrededor del contenido; copia al emitir, para reimprimir siempre lo mismo. */
export interface LetterheadDto {
  clinicName: string;
  branch:     { name: string; address: string | null; phone: string | null };
  provider:   { firstName: string; lastName: string; specialty: string; licenseNumber: string; degreeInstitution: string | null };
  patient:    { firstName: string; lastName: string; dateOfBirth: string; sex: string };
  /** Enlace temporal al logotipo con que se emitió */
  logoUrl:    string | null;
}

/** Como se guarda en `clinical_documents.letterhead`. Los emitidos antes de que hubiera logotipo no traen `logoKey`. */
type StoredLetterhead = Omit<LetterheadDto, 'logoUrl'> & { logoKey?: string | null };

export interface DocumentSummaryDto {
  id:          string;
  encounterId: string;
  type:        DocumentRow['type'];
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
}

/** Recetas, órdenes y constancias. Las lee quien puede leer completa la consulta de la que salen. */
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
    const { logoKey, ...letterhead } = row.letterhead as unknown as StoredLetterhead;
    return {
      ...toSummary(row),
      patientId:    row.encounter.specialtyRecord.patient.id,
      content:      row.content,
      letterhead:   { ...letterhead, logoUrl: logoKey && this.storage.enabled ? await this.storage.downloadUrl(logoKey) : null },
      cancelReason: row.cancelReason,
      cancelledBy:  row.cancelledBy,
      canCancel,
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
    const { firstName, lastName, dateOfBirth, sex } = row.specialtyRecord.patient;
    const { specialty, licenseNumber, degreeInstitution } = provider;
    const letterhead: StoredLetterhead = {
      clinicName: tenant.name,
      logoKey:    tenant.logoKey,
      branch:     { name: branch.name, address: branch.address, phone: branch.phone },
      provider:   { ...provider.user, specialty, licenseNumber, degreeInstitution },
      patient:    { firstName, lastName, dateOfBirth: dateOfBirth.toISOString().slice(0, 10), sex },
    };
    const { id } = await db.clinicalDocument.create({
      data: {
        encounterId, type: input.type, issuedById: user.id,
        content: input.content as Prisma.InputJsonValue, letterhead: letterhead as unknown as Prisma.InputJsonValue,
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
  return {
    id: row.id, encounterId: row.encounterId, type: row.type, folio: row.folio, issuedAt: row.issuedAt.toISOString(),
    provider: row.encounter.provider.user, cancelledAt: row.cancelledAt?.toISOString() ?? null,
  };
}
