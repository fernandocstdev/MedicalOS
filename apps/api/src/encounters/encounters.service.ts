import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient, type User } from '@medicalos/db';
import type { CreateAddendumInput, CreateVitalSignsInput, FormAnswers, OpenEncounterInput, UpdateEncounterInput } from '@medicalos/validations';
import { resolveSpecialtyId } from '../agenda/specialties';
import { normalizeSearch } from '../patients/patients.service';
import { discardDentalEntries, encounterDentalChart } from './dental-chart';
import { encounterAccess, readableConfidentiality, viewerOf, type Viewer } from './encounter-access';
import {
  accessTo, canAmend, ENCOUNTER_DETAIL_INCLUDE, ENCOUNTER_INCLUDE, NOT_CANCELLED, toDetail, toForm, toSummary,
  type EncounterDetailRow, type EncounterDto, type PreviousEncounterDto, type SpecialtyRecordDto,
} from './encounter-dto';
import { applyFormChanges, attachForm, isDuplicate, parseFormChanges } from './encounter-forms';

/**
 * Por qué no se pudo, para que el web muestre un mensaje claro.
 * - APPOINTMENT_CLOSED: la cita está cancelada o el paciente no asistió
 * - SIGNED: la consulta ya está firmada
 * - ENCOUNTER_CANCELLED: la consulta se canceló y ya no cambia
 * - HAS_DOCUMENTS: no se cancela con documentos vigentes; antes hay que cancelarlos
 * - NOT_SIGNED: solo una consulta firmada lleva adendas o se imprime
 * - INCOMPLETE: faltan datos obligatorios para firmar (`missing`)
 * - BRANCH_REQUIRED: hay que elegir con qué domicilio se emite el documento
 * - ALREADY_CANCELLED: el documento ya estaba cancelado
 * - NOT_STUDY_ORDER / UNKNOWN_STUDY: solo una orden lleva resultados, y de los estudios que pidió
 * - NOTHING_PENDING: la orden ya no espera resultados
 * - TOOTH_STATE: no aplica a la pieza como está (`teeth`), p. ej. caries en una ausente
 * - ALREADY_RECORDED: ya está en el odontograma
 * - LATER_CHANGES: algo registrado después lo reemplazó
 * - OTHER_ENCOUNTER: se registró en otra consulta, no se puede deshacer desde esta
 * - NOT_DENTAL: la especialidad no lleva odontograma
 * - NO_PROVIDER_PROFILE / NOT_YOUR_ENCOUNTER / CONFIDENTIAL: permisos (403)
 */
export type EncounterErrorCode =
  | 'APPOINTMENT_CLOSED' | 'SIGNED' | 'NOT_SIGNED' | 'INCOMPLETE' | 'ENCOUNTER_CANCELLED' | 'HAS_DOCUMENTS'
  | 'BRANCH_REQUIRED' | 'ALREADY_CANCELLED' | 'NOT_CONSENT' | 'FILE_NOT_AVAILABLE'
  | 'NOT_STUDY_ORDER' | 'UNKNOWN_STUDY' | 'NOTHING_PENDING'
  | 'TOOTH_STATE' | 'ALREADY_RECORDED' | 'LATER_CHANGES' | 'OTHER_ENCOUNTER' | 'NOT_DENTAL'
  | 'NO_PROVIDER_PROFILE' | 'NOT_YOUR_ENCOUNTER' | 'CONFIDENTIAL';

export const conflict  = (code: EncounterErrorCode, message: string, extra: object = {}) => new ConflictException({ code, message, ...extra });
export const forbidden = (code: EncounterErrorCode, message: string) => new ForbiddenException({ code, message });

type Actor = Pick<User, 'id' | 'role'>;

export interface DraftEncounterDto { id: string; startedAt: string; patient: { firstName: string; lastName: string } }

/** Un diagnóstico que el profesional ya usó */
export interface FrequentDiagnosisDto { cie10Code: string | null; description: string }

export interface RecentPatientDto { id: string; firstName: string; lastName: string; lastSeenAt: string }

/** Consultas que se devuelven de cada apartado. */
const RECORD_LIMIT  = 100;
const DRAFTS_LIMIT  = 20;
const RECENT_LIMIT  = 5;
/** Consultas que se revisan para juntar los pacientes recientes: uno mismo puede tener varias. */
const RECENT_SCAN   = 50;
const FREQUENT_LIMIT = 200;
/** Diagnósticos que se revisan, los últimos: lo que ya no se usa deja de sugerirse. */
const FREQUENT_SCAN  = 1000;

/** Consultas: notas de evolución, signos vitales, diagnósticos, firma y adendas (NOM-004, ADR 0007). */
@Injectable()
export class EncountersService {
  /**
   * Apartados del expediente, uno por especialidad, en orden alfabético; cada uno con sus consultas, las más
   * recientes primero. Las que no puede leer salen sin contenido.
   */
  async listByPatient(db: PrismaClient, user: Actor, patientId: string): Promise<SpecialtyRecordDto[]> {
    await this.ensurePatient(db, patientId);
    const [viewer, records] = await Promise.all([
      viewerOf(db, user),
      db.patientSpecialtyRecord.findMany({
        where:   { patientId, encounters: { some: NOT_CANCELLED } },
        include: {
          specialty:       { select: { id: true, name: true, confidential: true } },
          primaryProvider: { select: { id: true, user: { select: { firstName: true, lastName: true } } } },
          encounters:      { where: NOT_CANCELLED, include: ENCOUNTER_INCLUDE, orderBy: { createdAt: 'desc' }, take: RECORD_LIMIT },
          _count:          { select: { encounters: { where: NOT_CANCELLED } } },
        },
        orderBy: { specialty: { name: 'asc' } },
      }),
    ]);
    return records.map(({ id, specialty, primaryProvider, openedAt, encounters, _count }) => ({
      id, specialty,
      primaryProvider: { id: primaryProvider.id, ...primaryProvider.user },
      openedAt:        openedAt.toISOString(),
      encounterCount:  _count.encounters,
      encounters:      encounters.map((row) => toSummary(viewer, row)),
    }));
  }

  /** Consultas propias sin firmar, las más antiguas primero. */
  async drafts(db: PrismaClient, user: Actor): Promise<DraftEncounterDto[]> {
    const { provider } = await viewerOf(db, user);
    if (!provider) return [];
    const rows = await db.encounter.findMany({
      where:   { providerId: provider.id, status: 'DRAFT', startedAt: { not: null } },
      select:  { id: true, startedAt: true, specialtyRecord: { select: { patient: { select: { firstName: true, lastName: true } } } } },
      orderBy: { startedAt: 'asc' }, take: DRAFTS_LIMIT,
    });
    return rows.map((row) => ({ id: row.id, startedAt: row.startedAt!.toISOString(), patient: row.specialtyRecord.patient }));
  }

  /** Los últimos pacientes que atendió quien pregunta, sin repetir, el más reciente primero. */
  async recentPatients(db: PrismaClient, user: Actor): Promise<RecentPatientDto[]> {
    const { provider } = await viewerOf(db, user);
    if (!provider) return [];
    const rows = await db.encounter.findMany({
      where:   { ...NOT_CANCELLED, providerId: provider.id, startedAt: { not: null }, specialtyRecord: { patient: { deletedAt: null } } },
      select:  { startedAt: true, specialtyRecord: { select: { patient: { select: { id: true, firstName: true, lastName: true } } } } },
      orderBy: { startedAt: 'desc' }, take: RECENT_SCAN,
    });
    const recent = new Map<string, RecentPatientDto>();
    for (const { startedAt, specialtyRecord: { patient } } of rows) {
      if (!recent.has(patient.id)) recent.set(patient.id, { ...patient, lastSeenAt: startedAt!.toISOString() });
    }
    return [...recent.values()].slice(0, RECENT_LIMIT);
  }

  /** Los diagnósticos de las consultas que ha firmado quien pregunta, los más usados primero. */
  async frequentDiagnoses(db: PrismaClient, user: Actor): Promise<FrequentDiagnosisDto[]> {
    const { provider } = await viewerOf(db, user);
    if (!provider) return [];
    const rows = await db.encounterDiagnosis.findMany({
      where:   { encounter: { providerId: provider.id, status: 'SIGNED' } },
      select:  { cie10Code: true, description: true },
      orderBy: { encounter: { signedAt: 'desc' } }, take: FREQUENT_SCAN,
    });
    // Sin distinguir acentos ni mayúsculas; queda como se escribió la última vez
    const uses  = new Map<string, FrequentDiagnosisDto & { text: string; count: number }>();
    const coded = new Set<string>();
    for (const { cie10Code, description } of rows) {
      const text = normalizeSearch(description), key = `${cie10Code ?? ''}|${text}`;
      const use  = uses.get(key);
      if (use) use.count++;
      else uses.set(key, { cie10Code, description, text, count: 1 });
      if (cie10Code) coded.add(text);
    }
    return [...uses.values()]
      .filter(({ cie10Code, text }) => cie10Code || !coded.has(text)) // Con código, el que no lo lleva sobra
      .sort((a, b) => b.count - a.count).slice(0, FREQUENT_LIMIT)
      .map(({ cie10Code, description }) => ({ cie10Code, description }));
  }

  async get(db: PrismaClient, user: Actor, id: string): Promise<EncounterDto> {
    const { viewer, row } = await this.load(db, user, id);
    const detail = toDetail(viewer, row);
    const [dentalChart, previous] = await Promise.all([
      detail.access === 'FULL' && row.status !== 'CANCELLED' ? encounterDentalChart(db, row) : null,
      detail.can.edit ? this.previousOf(db, viewer, row) : null,
    ]);
    return { ...detail, dentalChart, previous };
  }

  /** Solo dice cuál es: su nota se lee con `get`, que queda en la bitácora. */
  private async previousOf(db: PrismaClient, viewer: Viewer, row: EncounterDetailRow): Promise<PreviousEncounterDto | null> {
    const found = await db.encounter.findFirst({
      where: {
        AND: [readableConfidentiality(viewer)],
        specialtyRecordId: row.specialtyRecordId, status: 'SIGNED', startedAt: { lt: row.startedAt ?? row.createdAt },
      },
      select:  { id: true, startedAt: true, provider: { select: { user: { select: { firstName: true, lastName: true } } } } },
      orderBy: { startedAt: 'desc' },
    });
    return found && { id: found.id, date: found.startedAt!.toISOString(), provider: found.provider.user };
  }

  /**
   * Abre la consulta de una cita (o la que ya tenía), o de un paciente sin cita. El médico la inicia y la
   * cita pasa a "En consulta"; Enfermería solo la abre para tomar signos vitales, sin iniciarla.
   */
  async open(db: PrismaClient, user: Actor, input: OpenEncounterInput, now = new Date()): Promise<EncounterDto> {
    const viewer = await viewerOf(db, user);
    const id = 'appointmentId' in input
      ? await this.openForAppointment(db, viewer, input.appointmentId, now)
      : await this.openWalkIn(db, viewer, input.patientId, now);
    await attachForm(db, id);
    return this.get(db, user, id);
  }

  private async openForAppointment(db: PrismaClient, viewer: Viewer, appointmentId: string, now: Date): Promise<string> {
    const appointment = await db.appointment.findFirst({
      where:   { id: appointmentId, patient: { deletedAt: null } },
      include: { provider: { include: { specialtyRef: true } }, encounter: { select: { id: true } } },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    const own = viewer.provider?.id === appointment.providerId;
    if (viewer.user.role !== 'NURSE' && !own) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only the appointment provider can start it');
    if (appointment.status === 'CANCELLED' || appointment.status === 'NO_SHOW') {
      throw conflict('APPOINTMENT_CLOSED', 'The appointment was cancelled or missed');
    }
    const specialtyId = appointment.provider.specialtyId ?? await resolveSpecialtyId(db, appointment.provider.specialty);
    const specialty   = appointment.provider.specialtyRef ?? await db.specialty.findUniqueOrThrow({ where: { id: specialtyId } });
    if (encounterAccess(viewer, { providerId: appointment.providerId, specialty }) === 'NONE') {
      throw forbidden('CONFIDENTIAL', 'Confidential specialty');
    }

    let id = appointment.encounter?.id;
    if (!id) {
      const record = await this.ensureRecord(db, appointment.patientId, specialtyId, appointment.providerId);
      id = await this.createOnce(db, {
        specialtyRecordId: record, appointmentId, providerId: appointment.providerId, branchId: appointment.branchId,
        // El motivo de la cita es el punto de partida de la nota
        reason: appointment.reason, startedAt: own ? now : null,
      });
    }
    if (own) {
      await db.encounter.updateMany({ where: { id, status: 'DRAFT', startedAt: null }, data: { startedAt: now } });
      await db.appointment.updateMany({
        where: { id: appointmentId, status: { in: ['PENDING', 'CONFIRMED', 'WAITING'] } }, data: { status: 'IN_PROGRESS' },
      });
    }
    return id;
  }

  private async openWalkIn(db: PrismaClient, viewer: Viewer, patientId: string, now: Date): Promise<string> {
    if (!viewer.provider) throw forbidden('NO_PROVIDER_PROFILE', 'Only a provider can start an encounter without appointment');
    await this.ensurePatient(db, patientId);
    const provider = await db.provider.findUniqueOrThrow({ where: { id: viewer.provider.id } });
    const specialtyId = provider.specialtyId ?? await resolveSpecialtyId(db, provider.specialty);
    const record = await this.ensureRecord(db, patientId, specialtyId, provider.id);
    return this.createOnce(db, { specialtyRecordId: record, appointmentId: null, providerId: provider.id, startedAt: now });
  }

  /** Crea la consulta, o devuelve la que ya existe de esa cita (o la abierta sin cita) si alguien se adelantó. */
  private async createOnce(
    db: PrismaClient,
    data: { specialtyRecordId: string; appointmentId: string | null; providerId: string; branchId?: string; reason?: string | null; startedAt: Date | null },
  ): Promise<string> {
    const existing = () => db.encounter.findFirst({
      where: data.appointmentId
        ? { appointmentId: data.appointmentId }
        : { specialtyRecordId: data.specialtyRecordId, providerId: data.providerId, appointmentId: null, status: 'DRAFT' },
      select: { id: true },
    });
    const found = await existing();
    if (found) return found.id;
    try {
      return (await db.encounter.create({ data, select: { id: true } })).id;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
      const raced = await existing();
      if (!raced) throw error;
      return raced.id;
    }
  }

  private async ensureRecord(db: PrismaClient, patientId: string, specialtyId: string, primaryProviderId: string): Promise<string> {
    const { id } = await db.patientSpecialtyRecord.upsert({
      where:  { patientId_specialtyId: { patientId, specialtyId } },
      update: {},
      create: { patientId, specialtyId, primaryProviderId },
      select: { id: true },
    });
    return id;
  }

  /** Guarda la nota; solo quien atiende y mientras no esté firmada. */
  async update(db: PrismaClient, user: Actor, id: string, input: UpdateEncounterInput, now = new Date()): Promise<EncounterDto> {
    const { row } = await this.loadEditable(db, user, id);
    const { diagnoses, form, ...fields } = input;
    const formChanges = form && parseFormChanges(toForm(row.form)?.definition ?? null, form);
    await db.$transaction(async (tx) => {
      const { count } = await tx.encounter.updateMany({
        where: { id, status: 'DRAFT' }, data: { ...fields, startedAt: row.startedAt ?? now },
      });
      if (count === 0) throw conflict('SIGNED', 'The encounter is already signed');
      if (diagnoses) {
        await tx.encounterDiagnosis.deleteMany({ where: { encounterId: id } });
        await tx.encounterDiagnosis.createMany({
          data: diagnoses.map((item, position) => ({
            encounterId: id, position, description: item.description, cie10Code: item.cie10Code ?? null, isPrimary: item.isPrimary,
          })),
        });
      }
      if (formChanges && Object.keys(formChanges).length > 0) {
        // Se lee dentro de la transacción: actualizar la consulta ya la bloqueó, así dos guardados no se pisan
        const { data } = await tx.formResponse.findUniqueOrThrow({ where: { encounterId: id }, select: { data: true } });
        await tx.formResponse.update({ where: { encounterId: id }, data: { data: applyFormChanges(data as FormAnswers, formChanges) } });
      }
    });
    return this.get(db, user, id);
  }

  /** Firma la consulta: la nota queda congelada y la cita, completada. */
  async sign(db: PrismaClient, user: Actor, id: string, now = new Date()): Promise<EncounterDto> {
    const { row } = await this.loadEditable(db, user, id);
    const missing = [
      ...(['reason', 'currentIllness', 'plan'] as const).filter((field) => !row[field]),
      ...(row.diagnoses.length === 0 ? ['diagnoses'] : []),
    ];
    if (missing.length > 0) throw conflict('INCOMPLETE', 'Missing required fields to sign', { missing });

    await db.$transaction(async (tx) => {
      const { count } = await tx.encounter.updateMany({
        where: { id, status: 'DRAFT' }, data: { status: 'SIGNED', signedAt: now, signedById: user.id, startedAt: row.startedAt ?? now },
      });
      if (count === 0) throw conflict('SIGNED', 'The encounter is already signed');
      if (row.appointmentId) {
        await tx.appointment.updateMany({ where: { id: row.appointmentId, status: 'IN_PROGRESS' }, data: { status: 'COMPLETED' } });
      }
    });
    return this.get(db, user, id);
  }

  /**
   * Cancela un borrador, p. ej. el que se abrió por error. Lo capturado se conserva sin contar en el expediente; lo que
   * hizo en el odontograma se deshace y la cita queda libre para atenderse otra vez.
   */
  async cancel(db: PrismaClient, user: Actor, id: string, now = new Date()): Promise<EncounterDto> {
    const { row } = await this.loadEditable(db, user, id);
    try {
      await db.$transaction(async (tx) => {
        // Primero la consulta: bloquea su renglón y nadie le emite un documento ni la firma a medias
        const { count } = await tx.encounter.updateMany({
          where: { id, status: 'DRAFT' }, data: { status: 'CANCELLED', cancelledAt: now, appointmentId: null },
        });
        if (count === 0) throw conflict('SIGNED', 'The encounter is no longer a draft');
        if (await tx.clinicalDocument.count({ where: { encounterId: id, cancelledAt: null } }) > 0) {
          throw conflict('HAS_DOCUMENTS', 'It has documents in force');
        }
        await discardDentalEntries(tx, id);
        if (row.appointmentId) {
          await tx.appointment.updateMany({
            where: { id: row.appointmentId, status: 'IN_PROGRESS' }, data: { status: row.appointment?.arrivedAt ? 'WAITING' : 'PENDING' },
          });
        }
      });
    } catch (error) {
      if (isDuplicate(error)) throw conflict('LATER_CHANGES', 'The chart changed');
      throw error;
    }
    return this.get(db, user, id);
  }

  async addVitalSigns(db: PrismaClient, user: Actor, id: string, input: CreateVitalSignsInput): Promise<EncounterDto> {
    await this.loadDraft(db, user, id);
    await db.vitalSigns.create({ data: { ...input, encounterId: id, recordedById: user.id } });
    return this.get(db, user, id);
  }

  /** Quita una toma capturada por error, solo antes de firmar. */
  async removeVitalSigns(db: PrismaClient, user: Actor, id: string, vitalSignsId: string): Promise<EncounterDto> {
    await this.loadDraft(db, user, id);
    const { count } = await db.vitalSigns.deleteMany({ where: { id: vitalSignsId, encounterId: id } });
    if (count === 0) throw new NotFoundException('Vital signs not found');
    return this.get(db, user, id);
  }

  async addAddendum(db: PrismaClient, user: Actor, id: string, input: CreateAddendumInput): Promise<EncounterDto> {
    const { viewer, row } = await this.load(db, user, id);
    if (row.status !== 'SIGNED') throw conflict('NOT_SIGNED', 'Only a signed encounter can be amended');
    if (!canAmend(viewer, row)) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only its specialty providers can amend it');
    await db.encounterAddendum.create({ data: { ...input, encounterId: id, authorId: user.id } });
    return this.get(db, user, id);
  }

  /** La consulta, si quien pregunta puede ver al menos una parte. */
  async load(db: PrismaClient, user: Actor, id: string): Promise<{ viewer: Viewer; row: EncounterDetailRow }> {
    const [viewer, row] = await Promise.all([
      viewerOf(db, user),
      db.encounter.findFirst({ where: { id, specialtyRecord: { patient: { deletedAt: null } } }, include: ENCOUNTER_DETAIL_INCLUDE }),
    ]);
    if (!row) throw new NotFoundException('Encounter not found');
    if (accessTo(viewer, row) === 'NONE') throw forbidden('CONFIDENTIAL', 'Confidential specialty');
    return { viewer, row };
  }

  private async loadDraft(db: PrismaClient, user: Actor, id: string) {
    const loaded = await this.load(db, user, id);
    requireDraft(loaded.row);
    return loaded;
  }

  /** La consulta, si quien pregunta la atiende y sigue en borrador. */
  async loadEditable(db: PrismaClient, user: Actor, id: string) {
    const loaded = await this.load(db, user, id);
    if (loaded.viewer.provider?.id !== loaded.row.providerId) throw forbidden('NOT_YOUR_ENCOUNTER', 'Only the treating provider can edit it');
    requireDraft(loaded.row);
    return loaded;
  }

  private async ensurePatient(db: PrismaClient, patientId: string): Promise<void> {
    const patient = await db.patient.findFirst({ where: { id: patientId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
  }
}

function requireDraft({ status }: Pick<EncounterDetailRow, 'status'>): void {
  if (status === 'CANCELLED') throw conflict('ENCOUNTER_CANCELLED', 'The encounter was cancelled');
  if (status !== 'DRAFT') throw conflict('SIGNED', 'The encounter is already signed');
}
