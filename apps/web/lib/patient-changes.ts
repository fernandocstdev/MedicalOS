import { BLOOD_TYPE_LABELS, HISTORY_TEXT_FIELDS, OBSTETRIC_FIELDS, SUBSTANCE_USE_LABELS, type BloodType, type SubstanceUse } from './medical-record';

type PersonName = { firstName: string; lastName: string } | null;
type Value = string | number | boolean | null;

export interface PatientChange { id: string; at: string; by: PersonName; action: string; fields: string[] }

export interface HistoryVersion {
  id:      string;
  at:      string;
  by:      PersonName;
  /** Primera versión guardada */
  initial: boolean;
  changes: { field: string; before: Value; after: Value }[];
}

/** `GET /patients/:id/changes` (Médico, Enfermería y Administrador). Los 100 más recientes de cada lista. */
export interface PatientChanges { changes: PatientChange[]; historyVersions: HistoryVersion[] }
export const CHANGES_LIMIT = 100;

const ACTION_LABELS: Record<string, string> = {
  'patient.create':            'Registro del paciente',
  'patient.update':            'Datos de la ficha',
  'patient.delete':            'Baja del paciente',
  'patient.medical.update':    'Antecedentes',
  'patient.allergy.add':       'Alergia agregada',
  'patient.allergy.remove':    'Alergia quitada',
  'patient.medication.add':    'Medicamento agregado',
  'patient.medication.remove': 'Medicamento quitado',
  'patient.file.add':          'Archivo agregado',
  'patient.file.place':        'Archivo ligado o sacado de una consulta',
  'patient.file.remove':       'Archivo quitado',
  'patient.photo.set':         'Fotografía guardada',
  'patient.photo.remove':      'Fotografía quitada',
};

/** Campos de los antecedentes, en el orden de la ficha. */
const HISTORY_LABELS: Record<string, string> = {
  bloodType: 'Tipo de sangre', noKnownAllergies: 'Niega alergias', noCurrentMedications: 'No toma medicamentos',
  smoking: 'Tabaquismo', alcohol: 'Alcohol',
  ...Object.fromEntries(HISTORY_TEXT_FIELDS.map(([field, label]) => [field, label])),
  ...Object.fromEntries(OBSTETRIC_FIELDS.map(([field, label]) => [field, label])),
  gynecoObstetricNotes: 'Notas gineco-obstétricas', notes: 'Observaciones',
};

const FIELD_LABELS: Record<string, string> = {
  ...HISTORY_LABELS,
  firstName: 'Nombre', lastName: 'Apellidos', dateOfBirth: 'Fecha de nacimiento', sex: 'Sexo', curp: 'CURP', phone: 'Teléfono',
  email: 'Correo', address: 'Domicilio', occupation: 'Ocupación', maritalStatus: 'Estado civil',
  emergencyContactName: 'Contacto de emergencia', emergencyContactRelationship: 'Parentesco del contacto',
  emergencyContactPhone: 'Teléfono del contacto', remindersOptOut: 'Recordatorios y avisos', tagIds: 'Etiquetas',
  // Del equipo, en la bitácora
  role: 'Rol', isActive: 'Acceso',
};

export const actionLabel = (action: string) => ACTION_LABELS[action] ?? 'Otro cambio';

/** Qué campos se editaron; al registrar o agregar algo no hace falta decirlos. */
export const changedFieldsText = ({ action, fields }: Pick<PatientChange, 'action' | 'fields'>) =>
  (action.endsWith('.update') ? fields.map((field) => FIELD_LABELS[field] ?? field).join(', ') : '');

export const historyFieldLabel = (field: string) => HISTORY_LABELS[field] ?? field;

export function historyValueText(field: string, value: Value): string {
  if (value === null || value === '') return '—';
  if (value === true) return 'Sí';
  if (field === 'bloodType') return BLOOD_TYPE_LABELS[value as BloodType] ?? String(value);
  if (field === 'smoking' || field === 'alcohol') return SUBSTANCE_USE_LABELS[value as SubstanceUse] ?? String(value);
  return String(value);
}

const ORDER = Object.keys(HISTORY_LABELS);
export const sortedChanges = ({ changes }: HistoryVersion) => [...changes].sort((a, b) => ORDER.indexOf(a.field) - ORDER.indexOf(b.field));

export const authorText = (by: PersonName) => (by ? `${by.firstName} ${by.lastName}` : 'Sin registro de quién');
