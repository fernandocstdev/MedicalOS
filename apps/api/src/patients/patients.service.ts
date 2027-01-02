import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Patient, type PrismaClient, type Tenant, type User } from '@medicalos/db';
import { patientStatusOf, type PatientActivity, type PatientStatusName, type PatientTagColor } from '@medicalos/types';
import type { CreatePatientInput, ListPatientsQuery, UpdatePatientInput } from '@medicalos/validations';
import { exportEncounters, type EncounterExportDto } from '../encounters/encounter-export';
import { exportCharges, type ChargeExportDto } from '../billing/charge-export';
import { exportQuotes, type QuoteExportDto } from '../quotes/quotes.service';
import { nextDate, zonedToUtc } from '../agenda/zoned-time';
import { StorageService } from '../storage/storage.service';
import { exportFiles, type FilesExportDto } from './patient-files';
import { readMedicalRecord, type MedicalRecordDto } from './medical-record';
import { readHistoryVersions, type HistoryVersionDto } from './patient-changes';

export interface PatientTagRef { id: string; name: string; color: PatientTagColor }

export interface PatientDto {
  id:             string;
  /** Número de expediente: consecutivo de la clínica */
  recordNumber:   number;
  firstName:      string;
  lastName:       string;
  dateOfBirth:    string;
  sex:            Patient['sex'];
  curp:           string | null;
  phone:          string;
  email:          string | null;
  consentGivenAt: string | null;
  /** Desde cuándo se opone a recibir recordatorios y avisos; null = los acepta */
  remindersOptOutAt: string | null;
  address:        string | null;
  occupation:     string | null;
  maritalStatus:  Patient['maritalStatus'];
  emergencyContact: { name: string | null; relationship: string | null; phone: string | null };
  /**
   * Alerta de alergias para todo el personal (sin el detalle, que es información médica):
   * `HAS` tiene alergias registradas, `NONE` niega alergias, `UNKNOWN` no se ha preguntado.
   */
  allergyStatus:  AllergyStatus;
  tags:           PatientTagRef[];
  hasPhoto:       boolean;
  createdAt:      string;
  updatedAt:      string;
}

/** La ficha, con un enlace temporal a la fotografía (`null` si no tiene o el almacenamiento no está configurado). */
export type PatientDetailDto = PatientDto & { photoUrl: string | null };

export type AllergyStatus = 'HAS' | 'NONE' | 'UNKNOWN';

/**
 * Todo lo que la clínica guarda de un paciente, para responder una solicitud de acceso (ARCO).
 * Incluye a pacientes dados de baja: sus datos siguen guardados por retención.
 */
export interface PatientExportDto extends FilesExportDto {
  generatedAt: string;
  clinic:      { name: string; legalName: string | null };
  patient:     PatientDetailDto & { deletedAt: string | null };
  appointments: {
    startsAt:           string;
    endsAt:             string;
    status:             string;
    reason:             string | null;
    cancelledAt:        string | null;
    cancellationReason: string | null;
    provider:           { firstName: string; lastName: string; specialty: string };
  }[];
  /** Consultas; las confidenciales, sin contenido si quien exporta no puede leerlas */
  encounters:   EncounterExportDto[];
  charges: ChargeExportDto[];
  quotes:  QuoteExportDto[];
  arcoRequests: { type: string; status: string; receivedOn: string; resolvedAt: string | null }[];
  /** Información médica de la ficha, con las alergias y medicamentos quitados (historial) */
  medical:      MedicalRecordDto;
  /** Versiones de los antecedentes, la más reciente primero */
  historyVersions: HistoryVersionDto[];
}

/** Resumen para listas y búsquedas: sin CURP ni correo. */
export type PatientSummaryDto = Pick<
  PatientDto, 'id' | 'recordNumber' | 'firstName' | 'lastName' | 'dateOfBirth' | 'sex' | 'phone' | 'tags' | 'createdAt'
>;

/** Renglón de la lista. A quien solo ve datos mínimos (contador) la fotografía y el estatus le llegan en `null`. */
export type PatientListItemDto = PatientSummaryDto & {
  /** Enlace temporal */
  photoUrl: string | null;
  status:   PatientStatusName | null;
};

export interface PatientPage {
  items:    PatientListItemDto[];
  total:    number;
  page:     number;
  pageSize: number;
}

const ACTIVE = { deletedAt: null } satisfies Prisma.PatientWhereInput;

const TAGS = { select: { id: true, name: true, color: true }, orderBy: { name: 'asc' } } satisfies Prisma.Patient$tagsArgs;

const SUMMARY = {
  id: true, recordNumber: true, firstName: true, lastName: true, dateOfBirth: true, sex: true, phone: true, createdAt: true, tags: TAGS,
} satisfies Prisma.PatientSelect;

/** Cuántos pacientes parecidos se muestran al registrar uno. */
const DUPLICATES_LIMIT = 5;

/**
 * Conflictos al guardar un paciente:
 * - CURP_TAKEN: otro paciente (aun dado de baja) tiene esa CURP
 * - POSSIBLE_DUPLICATE: ya hay pacientes parecidos (`patients`); se registra si vienen en `ignoreDuplicates`
 * - TAG_NOT_FOUND: alguna etiqueta ya no existe
 */
export type PatientConflictCode = 'CURP_TAKEN' | 'POSSIBLE_DUPLICATE' | 'TAG_NOT_FOUND';

const conflict = (code: PatientConflictCode, message: string, extra: object = {}) => new ConflictException({ code, message, ...extra });

/** Las etiquetas y lo necesario para calcular `allergyStatus` junto con el paciente. */
const DETAIL = {
  tags:           TAGS,
  medicalHistory: { select: { noKnownAllergies: true } },
  _count:         { select: { allergies: { where: { removedAt: null } } } },
} satisfies Prisma.PatientInclude;

@Injectable()
export class PatientsService {
  constructor(private readonly storage: StorageService) {}

  /** `fullAccess` es `false` para quien solo ve datos mínimos (contador): sin etiquetas ni su filtro, fotografía ni estatus. */
  async list(db: PrismaClient, timeZone: string, query: ListPatientsQuery, fullAccess = true): Promise<PatientPage> {
    const { registeredFrom, registeredTo } = query;
    const where: Prisma.PatientWhereInput = {
      ...ACTIVE,
      AND: searchFilters(query.q, fullAccess),
      ...(query.sex ? { sex: query.sex } : {}),
      ...(query.tagId && fullAccess ? { tags: { some: { id: query.tagId } } } : {}),
      ...(registeredFrom || registeredTo ? { createdAt: {
        ...(registeredFrom ? { gte: zonedToUtc(registeredFrom, '00:00', timeZone) } : {}),
        ...(registeredTo ? { lt: zonedToUtc(nextDate(registeredTo), '00:00', timeZone) } : {}),
      } } : {}),
    };
    const [rows, total] = await Promise.all([
      db.patient.findMany({
        where,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
        skip:    (query.page - 1) * query.pageSize,
        take:    query.pageSize,
        select:  { ...SUMMARY, photoKey: true },
      }),
      db.patient.count({ where }),
    ]);
    const activity = fullAccess ? await readActivity(db, rows.map(({ id }) => id)) : new Map<string, Activity>();
    return {
      items: await Promise.all(rows.map(async ({ photoKey, ...row }) => (fullAccess
        ? {
            ...toSummary(row),
            photoUrl: await this.photoUrl(photoKey),
            status:   patientStatusOf({ createdAt: row.createdAt, ...(activity.get(row.id) ?? NO_ACTIVITY) }),
          }
        : { ...toSummary(row), tags: [], photoUrl: null, status: null }))),
      total,
      page:     query.page,
      pageSize: query.pageSize,
    };
  }

  async get(db: PrismaClient, id: string): Promise<PatientDetailDto> {
    const patient = await this.find(db, id);
    return { ...toDto(patient), photoUrl: await this.photoUrl(patient.photoKey) };
  }

  private async find(db: PrismaClient, id: string): Promise<PatientWithDetail> {
    const patient = await db.patient.findFirst({ where: { id, ...ACTIVE }, include: DETAIL });
    if (!patient) throw new NotFoundException('Patient not found');
    return patient;
  }

  private async photoUrl(key: string | null): Promise<string | null> {
    return key && this.storage.enabled ? this.storage.downloadUrl(key) : null;
  }

  async create(db: PrismaClient, input: CreatePatientInput): Promise<PatientDto> {
    const { privacyConsent: _consent, ignoreDuplicates, remindersOptOut, dateOfBirth, ...fields } = input;
    const similar = await this.findSimilar(db, input, ignoreDuplicates);
    if (similar.length > 0) {
      throw conflict('POSSIBLE_DUPLICATE', 'Similar patients already exist', { patients: similar });
    }

    const now = new Date();
    const patient = await withConflictCheck(() => db.patient.create({
      data: {
        ...fields,
        dateOfBirth:       toDate(dateOfBirth),
        consentGivenAt:    now,
        remindersOptOutAt: remindersOptOut ? now : null,
        searchName:     searchNameOf(fields.firstName, fields.lastName),
      },
      include: DETAIL,
    }));
    return toDto(patient);
  }

  /** Activos que coinciden en al menos dos de: nombre completo, fecha de nacimiento y teléfono. */
  private async findSimilar(
    db: PrismaClient, input: Pick<CreatePatientInput, 'firstName' | 'lastName' | 'dateOfBirth' | 'phone'>, ignore: string[] = [],
  ): Promise<PatientSummaryDto[]> {
    const searchName  = searchNameOf(input.firstName, input.lastName);
    const dateOfBirth = toDate(input.dateOfBirth);
    const { phone }   = input;
    const rows = await db.patient.findMany({
      where: {
        ...ACTIVE,
        ...(ignore.length > 0 ? { id: { notIn: ignore } } : {}),
        OR: [{ searchName, dateOfBirth }, { searchName, phone }, { dateOfBirth, phone }],
      },
      select: SUMMARY, orderBy: { recordNumber: 'asc' }, take: DUPLICATES_LIMIT,
    });
    return rows.map(toSummary);
  }

  async update(db: PrismaClient, id: string, input: UpdatePatientInput): Promise<PatientDto> {
    const current = await this.find(db, id);
    const { dateOfBirth, remindersOptOut, tagIds, ...fields } = input;
    const tags = tagIds && [...new Set(tagIds)];
    if (tags?.length && (await db.patientTag.count({ where: { id: { in: tags } } })) !== tags.length) {
      throw conflict('TAG_NOT_FOUND', 'Some tags no longer exist');
    }
    const nameChanged = fields.firstName !== undefined || fields.lastName !== undefined;
    const patient = await withConflictCheck(() => db.patient.update({
      where: { id },
      data:  {
        ...fields,
        ...(dateOfBirth ? { dateOfBirth: toDate(dateOfBirth) } : {}),
        ...(tags ? { tags: { set: tags.map((tagId) => ({ id: tagId })) } } : {}),
        // Conserva la fecha original si ya se oponía
        ...(remindersOptOut === undefined ? {} : {
          remindersOptOutAt: remindersOptOut ? (current.remindersOptOutAt ?? new Date()) : null,
        }),
        ...(nameChanged
          ? { searchName: searchNameOf(fields.firstName ?? current.firstName, fields.lastName ?? current.lastName) }
          : {}),
      },
      include: DETAIL,
    }));
    return toDto(patient);
  }

  /** Datos del paciente para el derecho de acceso (ARCO), aunque esté dado de baja. */
  async export(db: PrismaClient, tenant: Pick<Tenant, 'name' | 'legalName'>, id: string, viewer: Pick<User, 'id' | 'role'>, now = new Date()): Promise<PatientExportDto> {
    const patient = await db.patient.findUnique({
      where:   { id },
      include: {
        appointments: {
          orderBy: { startsAt: 'desc' },
          include: { provider: { select: { specialty: true, user: { select: { firstName: true, lastName: true } } } } },
        },
        arcoRequests: { orderBy: { receivedOn: 'desc' } },
        ...DETAIL,
      },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    return {
      generatedAt: now.toISOString(),
      clinic:      { name: tenant.name, legalName: tenant.legalName },
      patient:     { ...toDto(patient), photoUrl: await this.photoUrl(patient.photoKey), deletedAt: patient.deletedAt?.toISOString() ?? null },
      appointments: patient.appointments.map((appointment) => ({
        startsAt:           appointment.startsAt.toISOString(),
        endsAt:             appointment.endsAt.toISOString(),
        status:             appointment.status,
        reason:             appointment.reason,
        cancelledAt:        appointment.cancelledAt?.toISOString() ?? null,
        cancellationReason: appointment.cancellationReason,
        provider: {
          firstName: appointment.provider.user.firstName,
          lastName:  appointment.provider.user.lastName,
          specialty: appointment.provider.specialty,
        },
      })),
      arcoRequests: patient.arcoRequests.map((request) => ({
        type:       request.type,
        status:     request.status,
        receivedOn: toDateString(request.receivedOn),
        resolvedAt: request.resolvedAt?.toISOString() ?? null,
      })),
      medical:    await readMedicalRecord(db, id, { includeRemoved: true }),
      historyVersions: await readHistoryVersions(db, id),
      ...await exportFiles(db, id, viewer),
      encounters: await exportEncounters(db, id, viewer),
      charges:    await exportCharges(db, id),
      quotes:     await exportQuotes(db, id),
    };
  }

  /** Borrado lógico: el expediente se conserva por retención (NOM-004). */
  async remove(db: PrismaClient, id: string): Promise<{ id: string }> {
    await this.find(db, id);
    await db.patient.update({ where: { id }, data: { deletedAt: new Date() } });
    return { id };
  }
}

/** Minúsculas y sin acentos: misma normalización que la migración `patients_search_name`. */
export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const searchNameOf = (firstName: string, lastName: string) => normalizeSearch(`${firstName} ${lastName}`).slice(0, 201);

/**
 * - Si son números ("55 1234", "+52 55-1234"), busca esos dígitos en el teléfono; si además puede ser un número de
 *   expediente ("42", "00042"), también ese. Con "#42" busca solo el expediente.
 * - Si no, cada palabra debe aparecer en el nombre completo sin acentos ("gomez" → "Gómez"),
 *   o ser la CURP completa.
 * - Una palabra con "@" se busca en el correo, aunque esté incompleta ("ana@", "@gmail.com"). Quien solo ve datos
 *   mínimos no ve el correo: tiene que escribirlo completo, para que la búsqueda no se lo revele.
 */
function searchFilters(q: string | undefined, fullAccess: boolean): Prisma.PatientWhereInput[] {
  if (!q) return [];
  const record = /^#?\s*(\d{1,9})$/.exec(q);
  const byRecord: Prisma.PatientWhereInput[] = record ? [{ recordNumber: Number(record[1]) }] : [];
  if (q.startsWith('#') && record) return byRecord;
  if (/^[\d\s\-+().]+$/.test(q)) {
    const digits = q.replace(/\D/g, '').replace(/^52(?=\d{10}$)/, '');
    const or = [...byRecord, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])];
    return or.length > 0 ? [{ OR: or }] : [];
  }
  return normalizeSearch(q).split(' ').filter(Boolean).slice(0, 5).map((token) => {
    if (token.includes('@')) return { email: fullAccess ? { contains: token } : token };
    const or: Prisma.PatientWhereInput[] = [{ searchName: { contains: token } }];
    if (token.length === 18) or.push({ curp: token.toUpperCase() });
    return { OR: or };
  });
}

type Activity = Omit<PatientActivity, 'createdAt'>;

const NO_ACTIVITY: Activity = { lastVisitAt: null, hasUpcoming: false };

/** Última visita (cita completada o consulta iniciada) y si hay una cita por venir, de los pacientes de una página. */
async function readActivity(db: PrismaClient, ids: string[]): Promise<Map<string, Activity>> {
  if (ids.length === 0) return new Map();
  const rows = await db.$queryRaw<({ id: string } & Activity)[]>`
    SELECT p.id,
           greatest(
             (SELECT max(a.starts_at) FROM appointments a WHERE a.patient_id = p.id AND a.status = 'COMPLETED'),
             (SELECT max(e.started_at) FROM encounters e JOIN patient_specialty_records r ON r.id = e.specialty_record_id
              WHERE r.patient_id = p.id AND e.status <> 'CANCELLED')
           ) AS "lastVisitAt",
           EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.id AND a.ends_at >= now()
                   AND a.status IN ('PENDING', 'CONFIRMED', 'WAITING', 'IN_PROGRESS')) AS "hasUpcoming"
    FROM patients p WHERE p.id = ANY(${ids}::uuid[])`;
  return new Map(rows.map(({ id, ...activity }) => [id, activity]));
}

async function withConflictCheck<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflict('CURP_TAKEN', 'A patient with this CURP already exists');
    }
    throw error;
  }
}

const toDate       = (value: string) => new Date(`${value}T00:00:00Z`);
const toDateString = (value: Date) => value.toISOString().slice(0, 10);

const toSummary = (row: Prisma.PatientGetPayload<{ select: typeof SUMMARY }>): PatientSummaryDto =>
  ({ ...row, dateOfBirth: toDateString(row.dateOfBirth), createdAt: row.createdAt.toISOString() });

type PatientWithDetail = Patient & {
  tags:           PatientTagRef[];
  medicalHistory: { noKnownAllergies: boolean } | null;
  _count:         { allergies: number };
};

export function allergyStatusOf(activeAllergies: number, noKnownAllergies: boolean): AllergyStatus {
  if (activeAllergies > 0) return 'HAS';
  return noKnownAllergies ? 'NONE' : 'UNKNOWN';
}

function toDto(patient: PatientWithDetail): PatientDto {
  return {
    id:             patient.id,
    recordNumber:   patient.recordNumber,
    firstName:      patient.firstName,
    lastName:       patient.lastName,
    dateOfBirth:    toDateString(patient.dateOfBirth),
    sex:            patient.sex,
    curp:           patient.curp,
    phone:          patient.phone,
    email:          patient.email,
    consentGivenAt: patient.consentGivenAt?.toISOString() ?? null,
    remindersOptOutAt: patient.remindersOptOutAt?.toISOString() ?? null,
    address:        patient.address,
    occupation:     patient.occupation,
    maritalStatus:  patient.maritalStatus,
    emergencyContact: {
      name:         patient.emergencyContactName,
      relationship: patient.emergencyContactRelationship,
      phone:        patient.emergencyContactPhone,
    },
    allergyStatus:  allergyStatusOf(patient._count.allergies, patient.medicalHistory?.noKnownAllergies ?? false),
    tags:           patient.tags,
    hasPhoto:       patient.photoKey !== null,
    createdAt:      patient.createdAt.toISOString(),
    updatedAt:      patient.updatedAt.toISOString(),
  };
}
