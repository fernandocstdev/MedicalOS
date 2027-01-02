import type { NOTE_TEMPLATE_FIELDS, VitalName } from '@medicalos/validations';
import type { DentalChartData, DentalEntry } from './dental';
import type { ClinicalDocument, DocumentBody } from './documents';
import type { EncounterForm } from './specialty-form';
import { searchText } from './utils';

export type EncounterStatus = 'DRAFT' | 'SIGNED' | 'CANCELLED';
/** `FULL`: la nota; `VITALS`: solo signos vitales; `NONE`: confidencial, solo se sabe que existe. */
export type EncounterAccess = 'FULL' | 'VITALS' | 'NONE';
type PersonName = { firstName: string; lastName: string };

export interface Diagnosis { cie10Code: string | null; description: string; isPrimary: boolean }
/** Cada elemento de `GET /encounters/frequent-diagnoses`, los más usados primero */
export type FrequentDiagnosis = Omit<Diagnosis, 'isPrimary'>;

/** Una consulta en la lista de su apartado. */
export interface EncounterSummary {
  id:        string;
  status:    EncounterStatus;
  date:      string;
  /** `false`: solo se abrió para tomar signos vitales */
  started:   boolean;
  specialty: { id: string; name: string; confidential: boolean };
  provider:  { id: string; firstName: string; lastName: string };
  access:    EncounterAccess;
  reason:    string | null;
  diagnoses: Diagnosis[];
}

/** Cada elemento de `GET /patients/:id/encounters`: el apartado de una especialidad en el expediente. */
export interface SpecialtyRecord {
  id:              string;
  specialty:       EncounterSummary['specialty'];
  /** Profesional responsable: quien abrió el apartado */
  primaryProvider: EncounterSummary['provider'];
  openedAt:        string;
  /** Total de consultas; `encounters` trae solo las más recientes */
  encounterCount:  number;
  encounters:      EncounterSummary[];
}

export type VitalSigns = Record<VitalName, number | null> & { id: string; measuredAt: string; recordedBy: PersonName };

export interface EncounterNote {
  reason:         string | null;
  currentIllness: string | null;
  physicalExam:   string | null;
  prognosis:      string | null;
  plan:           string | null;
  diagnoses:      Diagnosis[];
}

export interface Addendum { id: string; reason: string; content: string; createdAt: string; author: PersonName }

/** `GET /encounters/:id` */
export interface Encounter extends Omit<EncounterSummary, 'reason' | 'diagnoses'> {
  patient:       { id: string; recordNumber: number; firstName: string; lastName: string; dateOfBirth: string; sex: 'MALE' | 'FEMALE' | 'OTHER' };
  appointment:   { id: string; startsAt: string; status: string } | null;
  licenseNumber: string;
  vitalSigns:    VitalSigns[];
  note:          EncounterNote | null;
  /** `null` si no puede leer la nota o si la especialidad no tiene formulario */
  form:          EncounterForm | null;
  /** `null` si no puede leer la nota o si la especialidad no es dental */
  dentalChart:   DentalChartData | null;
  /** La consulta firmada antes en el mismo apartado; solo mientras se edita esta */
  previous:      { id: string; date: string; provider: PersonName } | null;
  signedAt:      string | null;
  signedBy:      PersonName | null;
  addenda:       Addendum[];
  cancelledAt:   string | null;
  can:           { edit: boolean; recordVitals: boolean; amend: boolean };
}

/** `GET /encounters/:id/sheet`: una consulta firmada, para imprimirla */
export type EncounterSheet = Encounter & { letterhead: ClinicalDocument['letterhead'] };

/** Consulta en la copia ARCO; `detail` es `null` si es confidencial para quien la genera. */
export interface EncounterExport extends Pick<EncounterSummary, 'date' | 'status' | 'specialty' | 'provider'> {
  detail: (Pick<Encounter, 'note' | 'form' | 'vitalSigns' | 'addenda' | 'signedAt'> & {
    dentalEntries: DentalEntry[];
    documents: (DocumentBody & { folio: number; cancelledAt: string | null; closureReason: string | null })[];
  }) | null;
}

/** Campos de la nota, en el orden de la nota de evolución (NOM-004). */
export const NOTE_FIELDS = [
  { name: 'reason',         label: 'Motivo de consulta',              rows: 1, max: 500,  required: true,  placeholder: '' },
  { name: 'currentIllness', label: 'Padecimiento actual o evolución', rows: 4, max: 5000, required: true,  placeholder: 'Inicio, síntomas, evolución, tratamientos previos…' },
  { name: 'physicalExam',   label: 'Exploración física',              rows: 3, max: 5000, required: false, placeholder: '' },
  { name: 'plan',           label: 'Plan e indicaciones',             rows: 4, max: 5000, required: true,  placeholder: 'Tratamiento, estudios, cuidados y próxima cita' },
  { name: 'prognosis',      label: 'Pronóstico',                      rows: 1, max: 1000, required: false, placeholder: '' },
] as const;

export type NoteFieldName = (typeof NOTE_FIELDS)[number]['name'];

/** Lo que se puede traer de una plantilla o de otra consulta: todo menos el motivo, que es de cada una. */
export type ReusableField = (typeof NOTE_TEMPLATE_FIELDS)[number];
export const REUSABLE_FIELDS = NOTE_FIELDS.filter((field): field is Extract<typeof field, { name: ReusableField }> => field.name !== 'reason');
export type NoteTexts = Record<ReusableField, string | null>;

/** Cada elemento de `GET /note-templates` */
export interface NoteTemplate extends NoteTexts { id: string; name: string }

/** Agrega un texto a lo ya escrito, sin reemplazarlo ni repetirlo. */
export const appendText = (current: string, added: string) =>
  !current.trim() ? added : current.includes(added) ? current : `${current.trimEnd()}\n${added}`;

/** Agrega los diagnósticos que faltan; el principal ya elegido se conserva. */
export function appendDiagnoses(current: Diagnosis[], added: Diagnosis[]): Diagnosis[] {
  const known = new Set(current.map(({ description }) => searchText(description).trim()));
  const hasPrimary = current.some(({ isPrimary }) => isPrimary);
  return [
    ...current,
    ...added.filter(({ description }) => !known.has(searchText(description).trim())).map((item) => ({ ...item, isPrimary: item.isPrimary && !hasPrimary })),
  ].slice(0, MAX_DIAGNOSES);
}

/** Lo obligatorio para completarla, como lo devuelve la API en `missing`. */
export const REQUIRED_LABELS: Record<string, string> = {
  ...Object.fromEntries(NOTE_FIELDS.map(({ name, label }) => [name, label])),
  diagnoses: 'Al menos un diagnóstico',
};

/** Índice de masa corporal, con un decimal. */
export function bodyMassIndex({ weightKg, heightCm }: Pick<VitalSigns, 'weightKg' | 'heightCm'>): number | null {
  if (!weightKg || !heightCm) return null;
  return Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
}

/** Datos capturados de una toma: `['Presión', '120/80 mmHg']`; omite lo vacío. */
export function vitalRows(vitals: VitalSigns): [string, string][] {
  const bmi = bodyMassIndex(vitals);
  const rows: [string, string | null][] = [
    ['Presión', vitals.systolic === null ? null : `${vitals.systolic}/${vitals.diastolic} mmHg`],
    ['Frecuencia cardiaca', vitals.heartRate === null ? null : `${vitals.heartRate} lpm`],
    ['Frecuencia respiratoria', vitals.respiratoryRate === null ? null : `${vitals.respiratoryRate} rpm`],
    ['Temperatura', vitals.temperatureC === null ? null : `${vitals.temperatureC} °C`],
    ['Saturación', vitals.spo2 === null ? null : `${vitals.spo2} %`],
    ['Glucosa', vitals.glucose === null ? null : `${vitals.glucose} mg/dL`],
    ['Peso', vitals.weightKg === null ? null : `${vitals.weightKg} kg`],
    ['Talla', vitals.heightCm === null ? null : `${vitals.heightCm} cm`],
    ['IMC', bmi === null ? null : String(bmi)],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== null);
}

export const MAX_DIAGNOSES = 20;
const SUGGESTIONS = 6;

/** Los que contienen todas las palabras escritas, o cuyo código empieza así (`J06` o `J069`); sin texto, los más usados. */
export function suggestDiagnoses(options: FrequentDiagnosis[], query: string): FrequentDiagnosis[] {
  const text = searchText(query).trim(), words = text.split(/\s+/), code = text.replace('.', '');
  return options.filter(({ cie10Code, description }) => {
    const known = searchText(description);
    return words.every((word) => known.includes(word)) || cie10Code?.replace('.', '').toLowerCase().startsWith(code);
  }).slice(0, SUGGESTIONS);
}

export const diagnosisText = ({ cie10Code, description }: FrequentDiagnosis) => (cie10Code ? `${cie10Code} · ${description}` : description);
