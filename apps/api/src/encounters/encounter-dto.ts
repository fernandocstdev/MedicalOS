import { Prisma } from '@medicalos/db';
import type { FormAnswers, FormDefinition } from '@medicalos/validations';
import type { DentalChartDto } from './dental-chart';
import { encounterAccess, type EncounterAccess, type Viewer } from './encounter-access';

/** Las que cuentan en el expediente. Una cancelada se conserva, pero solo se abre con su enlace y en la copia ARCO. */
export const NOT_CANCELLED = { status: { not: 'CANCELLED' } } satisfies Prisma.EncounterWhereInput;

const NAME = { select: { firstName: true, lastName: true } } as const;
type PersonName = { firstName: string; lastName: string };

export const ENCOUNTER_INCLUDE = {
  specialtyRecord: {
    include: {
      specialty: { select: { id: true, name: true, confidential: true } },
      patient:   { select: { id: true, recordNumber: true, firstName: true, lastName: true, dateOfBirth: true, sex: true } },
    },
  },
  provider:    { select: { id: true, specialtyId: true, licenseNumber: true, user: NAME } },
  appointment: { select: { id: true, startsAt: true, status: true, arrivedAt: true } },
  signedBy:    NAME,
  vitalSigns:  { include: { recordedBy: NAME }, orderBy: { measuredAt: 'desc' } },
  diagnoses:   { orderBy: { position: 'asc' } },
  addenda:     { include: { author: NAME }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.EncounterInclude;
export type EncounterRow = Prisma.EncounterGetPayload<{ include: typeof ENCOUNTER_INCLUDE }>;

/** Con el formulario: solo para el detalle, su definición pesa y las listas no la usan. */
export const ENCOUNTER_DETAIL_INCLUDE = {
  ...ENCOUNTER_INCLUDE,
  form: { select: { data: true, version: { select: { version: true, definition: true } } } },
} satisfies Prisma.EncounterInclude;
export type EncounterDetailRow = Prisma.EncounterGetPayload<{ include: typeof ENCOUNTER_DETAIL_INCLUDE }>;

export interface DiagnosisDto { cie10Code: string | null; description: string; isPrimary: boolean }

export interface EncounterSummaryDto {
  id:         string;
  status:     EncounterRow['status'];
  /** Inicio de la consulta; si solo se tomaron signos vitales, cuándo se abrió */
  date:       string;
  started:    boolean;
  specialty:  { id: string; name: string; confidential: boolean };
  provider:   { id: string; firstName: string; lastName: string };
  access:     EncounterAccess;
  /** Vacíos si `access` no es `FULL` */
  reason:     string | null;
  diagnoses:  DiagnosisDto[];
}

/** Apartado del expediente: las consultas del paciente en una especialidad (ADR 0007). */
export interface SpecialtyRecordDto {
  id:              string;
  specialty:       EncounterSummaryDto['specialty'];
  /** Profesional responsable: quien abrió el apartado */
  primaryProvider: EncounterSummaryDto['provider'];
  openedAt:        string;
  /** Total de consultas; `encounters` trae solo las más recientes */
  encounterCount:  number;
  encounters:      EncounterSummaryDto[];
}

export interface VitalSignsDto {
  id:              string;
  weightKg:        number | null;
  heightCm:        number | null;
  systolic:        number | null;
  diastolic:       number | null;
  heartRate:       number | null;
  respiratoryRate: number | null;
  temperatureC:    number | null;
  spo2:            number | null;
  glucose:         number | null;
  measuredAt:      string;
  recordedBy:      PersonName;
}

export interface EncounterNoteDto {
  reason:         string | null;
  currentIllness: string | null;
  physicalExam:   string | null;
  prognosis:      string | null;
  plan:           string | null;
  diagnoses:      DiagnosisDto[];
}

/** Formulario de la especialidad, con la versión con que se capturó */
export interface EncounterFormDto { version: number; definition: FormDefinition; data: FormAnswers }

export interface AddendumDto { id: string; reason: string; content: string; createdAt: string; author: PersonName }

export interface PreviousEncounterDto { id: string; date: string; provider: PersonName }

export interface EncounterDto extends Omit<EncounterSummaryDto, 'reason' | 'diagnoses'> {
  patient:     { id: string; recordNumber: number; firstName: string; lastName: string; dateOfBirth: string; sex: string };
  appointment: { id: string; startsAt: string; status: string } | null;
  licenseNumber: string;
  vitalSigns:  VitalSignsDto[];
  /** `null` si quien consulta solo puede ver los signos vitales */
  note:        EncounterNoteDto | null;
  /** `null` si solo ve los signos vitales o si la especialidad no tiene formulario */
  form:        EncounterFormDto | null;
  /** `null` si solo ve los signos vitales o si la especialidad no es dental */
  dentalChart: DentalChartDto | null;
  /** La última firmada antes en el mismo apartado, para partir de su nota. Solo mientras quien pregunta la edita */
  previous:    PreviousEncounterDto | null;
  signedAt:    string | null;
  signedBy:    PersonName | null;
  addenda:     AddendumDto[];
  cancelledAt: string | null;
  /** Qué puede hacer quien la consulta */
  can: { edit: boolean; recordVitals: boolean; amend: boolean };
}

export const accessTo = (viewer: Viewer, row: EncounterRow) =>
  encounterAccess(viewer, { providerId: row.providerId, specialty: row.specialtyRecord.specialty });

const toDiagnosis = ({ cie10Code, description, isPrimary }: EncounterRow['diagnoses'][number]): DiagnosisDto =>
  ({ cie10Code, description, isPrimary });

export function toSummary(viewer: Viewer, row: EncounterRow): EncounterSummaryDto {
  const access = accessTo(viewer, row);
  return {
    id:        row.id,
    status:    row.status,
    date:      (row.startedAt ?? row.createdAt).toISOString(),
    started:   row.startedAt !== null,
    specialty: row.specialtyRecord.specialty,
    provider:  { id: row.provider.id, ...row.provider.user },
    access,
    reason:    access === 'FULL' ? row.reason : null,
    diagnoses: access === 'FULL' ? row.diagnoses.map(toDiagnosis) : [],
  };
}

export function toVitalSigns(row: EncounterRow['vitalSigns'][number]): VitalSignsDto {
  const number = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));
  return {
    id: row.id, weightKg: number(row.weightKg), heightCm: number(row.heightCm),
    systolic: row.systolic, diastolic: row.diastolic, heartRate: row.heartRate, respiratoryRate: row.respiratoryRate,
    temperatureC: number(row.temperatureC), spo2: row.spo2, glucose: row.glucose,
    measuredAt: row.measuredAt.toISOString(), recordedBy: row.recordedBy,
  };
}

export const toForm = (form: EncounterDetailRow['form']): EncounterFormDto | null => form && {
  version:    form.version.version,
  definition: form.version.definition as unknown as FormDefinition,
  data:       form.data as FormAnswers,
};

/** Detalle de la consulta. Solo con acceso (`FULL` o `VITALS`): quien llama ya rechazó `NONE`. */
export function toDetail(viewer: Viewer, row: EncounterDetailRow): Omit<EncounterDto, 'dentalChart' | 'previous'> {
  const { reason, diagnoses, ...summary } = toSummary(viewer, row);
  const full   = summary.access === 'FULL';
  const draft  = row.status === 'DRAFT';
  const own    = viewer.provider?.id === row.providerId;
  const patient = row.specialtyRecord.patient;
  return {
    ...summary,
    patient:       { ...patient, dateOfBirth: patient.dateOfBirth.toISOString().slice(0, 10) },
    appointment:   row.appointment && { id: row.appointment.id, status: row.appointment.status, startsAt: row.appointment.startsAt.toISOString() },
    licenseNumber: row.provider.licenseNumber,
    vitalSigns:    row.vitalSigns.map(toVitalSigns),
    note: full
      ? { reason, currentIllness: row.currentIllness, physicalExam: row.physicalExam, prognosis: row.prognosis, plan: row.plan, diagnoses }
      : null,
    form:     full ? toForm(row.form) : null,
    signedAt: row.signedAt?.toISOString() ?? null,
    signedBy: row.signedBy,
    addenda:  full
      ? row.addenda.map(({ id, reason: why, content, createdAt, author }) => ({ id, reason: why, content, createdAt: createdAt.toISOString(), author }))
      : [],
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    can: {
      edit:         draft && own,
      recordVitals: draft && summary.access !== 'NONE',
      amend:        row.status === 'SIGNED' && full && canAmend(viewer, row),
    },
  };
}

/** Corrigen una nota firmada quien la atendió o un profesional de la misma especialidad (p. ej. si ya no trabaja ahí). */
export const canAmend = ({ provider }: Viewer, row: EncounterRow) =>
  provider !== null && (provider.id === row.providerId || provider.specialtyId === row.specialtyRecord.specialty.id);
