import { Injectable } from '@nestjs/common';
import type { Prisma, PrismaClient, User } from '@medicalos/db';
import { auditKindOf, type AuditKind } from '@medicalos/types';
import type { AuditLogQuery } from '@medicalos/validations';
import { nextDate, zonedToUtc } from '../agenda/zoned-time';
import { encounterAccess, viewerOf, type Viewer } from '../encounters/encounter-access';

interface PersonName { firstName: string; lastName: string }
export type AuditPatientRef = PersonName & { id: string; deleted: boolean };

export interface AuditLogEntryDto {
  id:       string;
  at:       string;
  /** null: la persona ya no existe */
  by:       PersonName | null;
  kind:     AuditKind;
  /** null si es de una consulta confidencial que no puede leer: solo se sabe quién, cuándo y si leyó o cambió */
  action:   string | null;
  patient:  AuditPatientRef | null;
  /** Persona del equipo afectada, si no es quien lo hizo */
  subject:  PersonName | null;
  /** Del cobro, presupuesto o documento */
  folio:    number | null;
  /** Campos cambiados, solo de la ficha y del equipo: los de una consulta describirían la nota */
  fields:   string[];
  ip:       string | null;
}

export interface AuditLogPageDto {
  items:   AuditLogEntryDto[];
  /** Quedan registros anteriores al último */
  hasMore: boolean;
  /** Paciente por el que se filtró, aunque esté dado de baja */
  patient: AuditPatientRef | null;
}

const PAGE_SIZE = 50;

const NAME    = { firstName: true, lastName: true } as const;
const PATIENT = { select: { id: true, ...NAME, deletedAt: true } } as const;
const ENCOUNTER = {
  select: { id: true, providerId: true, specialtyRecord: { select: { patient: PATIENT, specialty: { select: { id: true, confidential: true } } } } },
} as const satisfies Prisma.EncounterDefaultArgs;

type PatientRow   = Prisma.PatientGetPayload<typeof PATIENT>;
type EncounterRow = Prisma.EncounterGetPayload<typeof ENCOUNTER>;

/** Lo que se sabe del registro afectado, además de su id. */
interface Target { patient?: PatientRow; encounter?: EncounterRow | null; subject?: PersonName; folio?: number }

const KIND_FILTER: Record<AuditKind, Prisma.AuditLogWhereInput> = {
  READ:   { action: { endsWith: '.read' } },
  EXPORT: { action: { endsWith: '.export' } },
  CHANGE: { NOT: [{ action: { endsWith: '.read' } }, { action: { endsWith: '.export' } }] },
};

const toPatient = ({ deletedAt, ...patient }: PatientRow): AuditPatientRef => ({ ...patient, deleted: deletedAt !== null });

/** Consulta de la bitácora, de lo más reciente a lo más antiguo. */
@Injectable()
export class AuditLogService {
  async list(db: PrismaClient, timeZone: string, user: Pick<User, 'id' | 'role'>, query: AuditLogQuery): Promise<AuditLogPageDto> {
    const { userId, patientId, kind, from, to, before } = query;
    const [viewer, patient, ofPatient] = await Promise.all([
      viewerOf(db, user),
      patientId ? db.patient.findUnique({ where: { id: patientId }, ...PATIENT }) : null,
      patientId ? this.entitiesOf(db, patientId) : null,
    ]);
    const rows = await db.auditLog.findMany({
      where: {
        ...(userId ? { userId } : {}),
        ...(from || to ? { createdAt: {
          ...(from ? { gte: zonedToUtc(from, '00:00', timeZone) } : {}),
          ...(to ? { lt: zonedToUtc(nextDate(to), '00:00', timeZone) } : {}),
        } } : {}),
        AND: [kind ? KIND_FILTER[kind] : {}, ofPatient ? { OR: ofPatient } : {}],
      },
      include: { user: { select: NAME } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(before ? { cursor: { id: before }, skip: 1 } : {}),
      // Uno de más, para saber si quedan
      take: PAGE_SIZE + 1,
    });
    const page    = rows.slice(0, PAGE_SIZE);
    const targets = await this.targetsOf(db, page);

    return {
      items: page.map((row) => {
        const target   = targets.get(row.entityId) ?? {};
        const reserved = target.encounter ? !this.canRead(viewer, target.encounter) : false;
        const rowPatient = target.patient ?? target.encounter?.specialtyRecord.patient;
        const showFields = (row.entityType === 'Patient' || row.entityType === 'User') && row.action.endsWith('.update');
        return {
          id:      row.id,
          at:      row.createdAt.toISOString(),
          by:      row.user,
          kind:    auditKindOf(row.action),
          action:  reserved ? null : row.action,
          patient: rowPatient ? toPatient(rowPatient) : null,
          subject: row.entityId === row.userId ? null : target.subject ?? null,
          folio:   reserved ? null : target.folio ?? null,
          fields:  showFields ? (row.changes as { fields?: string[] } | null)?.fields ?? [] : [],
          ip:      row.ipAddress,
        };
      }),
      hasMore: rows.length > PAGE_SIZE,
      patient: patient && toPatient(patient),
    };
  }

  private canRead(viewer: Viewer, { providerId, specialtyRecord }: EncounterRow) {
    return encounterAccess(viewer, { providerId, specialty: specialtyRecord.specialty }) === 'FULL';
  }

  /** La bitácora guarda el registro afectado, no el paciente: todo lo que es suyo. */
  private async entitiesOf(db: PrismaClient, patientId: string): Promise<Prisma.AuditLogWhereInput[]> {
    const own = { where: { patientId }, select: { id: true } } as const;
    const ofRecord = { specialtyRecord: { patientId } };
    const [appointments, encounters, documents, files, charges, quotes, requests] = await Promise.all([
      db.appointment.findMany(own),
      db.encounter.findMany({ where: ofRecord, select: { id: true } }),
      db.clinicalDocument.findMany({ where: { encounter: ofRecord }, select: { id: true } }),
      db.patientFile.findMany(own),
      db.charge.findMany(own),
      db.quote.findMany(own),
      db.arcoRequest.findMany(own),
    ]);
    const owned: Record<string, { id: string }[]> = {
      Patient: [{ id: patientId }], Appointment: appointments, Encounter: encounters, ClinicalDocument: documents, PatientFile: files,
      Charge: charges, Quote: quotes, ArcoRequest: requests,
    };
    return Object.entries(owned).filter(([, rows]) => rows.length > 0)
      .map(([entityType, rows]) => ({ entityType, entityId: { in: rows.map(({ id }) => id) } }));
  }

  /** Paciente, persona del equipo y folio de los registros de una página. */
  private async targetsOf(db: PrismaClient, rows: { entityType: string; entityId: string }[]): Promise<Map<string, Target>> {
    const where = (type: string) => ({ id: { in: [...new Set(rows.filter((row) => row.entityType === type).map((row) => row.entityId))] } });
    const patient = PATIENT;
    const [patients, appointments, encounters, documents, files, charges, quotes, requests, users, providers] = await Promise.all([
      db.patient.findMany({ where: where('Patient'), ...PATIENT }),
      db.appointment.findMany({ where: where('Appointment'), select: { id: true, patient } }),
      db.encounter.findMany({ where: where('Encounter'), ...ENCOUNTER }),
      db.clinicalDocument.findMany({ where: where('ClinicalDocument'), select: { id: true, folio: true, encounter: ENCOUNTER } }),
      db.patientFile.findMany({ where: where('PatientFile'), select: { id: true, patient, encounter: ENCOUNTER } }),
      db.charge.findMany({ where: where('Charge'), select: { id: true, folio: true, patient } }),
      db.quote.findMany({ where: where('Quote'), select: { id: true, folio: true, patient } }),
      db.arcoRequest.findMany({ where: where('ArcoRequest'), select: { id: true, patient } }),
      db.user.findMany({ where: where('User'), select: { id: true, ...NAME } }),
      db.provider.findMany({ where: where('Provider'), select: { id: true, user: { select: NAME } } }),
    ]);
    const targets: [string, Target][] = [
      ...patients.map((row): [string, Target] => [row.id, { patient: row }]),
      ...encounters.map((row): [string, Target] => [row.id, { encounter: row }]),
      ...users.map(({ id, ...subject }): [string, Target] => [id, { subject }]),
      ...providers.map((row): [string, Target] => [row.id, { subject: row.user }]),
      ...[...appointments, ...documents, ...files, ...charges, ...quotes, ...requests].map(({ id, ...target }): [string, Target] => [id, target]),
    ];
    return new Map(targets);
  }
}
