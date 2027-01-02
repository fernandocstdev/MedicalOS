import type { PatientStatusName, PatientTagColor } from '@medicalos/types';

export type Sex = 'MALE' | 'FEMALE' | 'OTHER';

export interface PatientTagRef { id: string; name: string; color: PatientTagColor }

export const TAG_COLOR_LABELS: Record<PatientTagColor, string> = {
  GRAY: 'Gris', BLUE: 'Azul', TEAL: 'Turquesa', GREEN: 'Verde', YELLOW: 'Amarillo', ORANGE: 'Naranja', RED: 'Rojo', PINK: 'Rosa', PURPLE: 'Morado',
};

/** `GET /patient-tags` */
export interface PatientTag extends PatientTagRef {
  /** Pacientes activos que la tienen */
  patients: number;
}

export interface PatientSummary {
  id:          string;
  recordNumber: number;
  firstName:   string;
  lastName:    string;
  dateOfBirth: string;
  sex:         Sex;
  phone:       string;
  /** Vacías para quien no abre fichas (contador) */
  tags:        PatientTagRef[];
  createdAt:   string;
}

/** Renglón de la lista. */
export interface PatientListItem extends PatientSummary {
  /** Enlace temporal a la fotografía; null si no tiene, o para quien no abre fichas */
  photoUrl: string | null;
  /** null para quien no abre fichas */
  status:   PatientStatusName | null;
}

/** Lo que necesita un selector de paciente. */
export type PatientRef = Pick<PatientSummary, 'id' | 'firstName' | 'lastName' | 'phone'> & {
  /** `41 años, mujer. Expediente 00128`; sin él se muestra el teléfono */
  detail?: string;
};

export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'COHABITING' | 'DIVORCED' | 'WIDOWED';
/** `HAS`: hay registros vigentes; `NONE`: el paciente lo niega; `UNKNOWN`: no se ha preguntado. */
export type RecordStatus = 'HAS' | 'NONE' | 'UNKNOWN';

export interface Patient extends PatientSummary {
  curp:           string | null;
  email:          string | null;
  consentGivenAt: string | null;
  /** Desde cuándo se opone a recibir recordatorios y avisos; null = los acepta */
  remindersOptOutAt: string | null;
  address:        string | null;
  occupation:     string | null;
  maritalStatus:  MaritalStatus | null;
  emergencyContact: { name: string | null; relationship: string | null; phone: string | null };
  /** Alerta visible para todo el personal; el detalle es información médica */
  allergyStatus:  RecordStatus;
  hasPhoto:       boolean;
  /** Enlace temporal a la fotografía; solo al pedir la ficha */
  photoUrl?:      string | null;
  updatedAt:      string;
}

export const MARITAL_STATUS_LABELS: Record<MaritalStatus, string> = {
  SINGLE: 'Soltero(a)', MARRIED: 'Casado(a)', COHABITING: 'Unión libre', DIVORCED: 'Divorciado(a)', WIDOWED: 'Viudo(a)',
};

/** Valores de la ficha como texto, para el formulario y para comparar qué cambió al editar. */
export function patientFormValues(p: Patient): Record<string, string> {
  return {
    firstName: p.firstName, lastName: p.lastName, dateOfBirth: p.dateOfBirth, sex: p.sex,
    curp: p.curp ?? '', phone: p.phone, email: p.email ?? '', remindersOptOut: p.remindersOptOutAt ? 'on' : '',
    address: p.address ?? '', occupation: p.occupation ?? '', maritalStatus: p.maritalStatus ?? '',
    emergencyContactName: p.emergencyContact.name ?? '',
    emergencyContactRelationship: p.emergencyContact.relationship ?? '',
    emergencyContactPhone: p.emergencyContact.phone ?? '',
  };
}

export interface PatientPage {
  items:    PatientListItem[];
  total:    number;
  page:     number;
  pageSize: number;
}

/** Filtros de la lista de pacientes, como van en la dirección. */
export const PATIENT_FILTERS = ['tagId', 'sex', 'registeredFrom', 'registeredTo'] as const;
export type PatientFilter = (typeof PATIENT_FILTERS)[number];

export const SEX_LABELS: Record<Sex, string> = { FEMALE: 'Femenino', MALE: 'Masculino', OTHER: 'Otro' };

/** Aún no cumple 18 años en `today`; ambas, `AAAA-MM-DD`. */
export const isMinor = (dateOfBirth: string, today: string) => `${Number(dateOfBirth.slice(0, 4)) + 18}${dateOfBirth.slice(4)}` > today;

/** Edad a partir de `AAAA-MM-DD`: en años, en meses hasta cumplir dos años y en días el primer mes. */
export function ageText(dateOfBirth: string, today = new Date()): string {
  const [year, month, day] = dateOfBirth.split('-').map(Number);
  const months = (today.getFullYear() - year) * 12 + today.getMonth() + 1 - month - (today.getDate() < day ? 1 : 0);
  const unit = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  if (months >= 24) return unit(Math.floor(months / 12), 'año', 'años');
  if (months >= 1) return unit(months, 'mes', 'meses');
  const days = Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(year, month - 1, day)) / 864e5);
  return unit(Math.max(0, days), 'día', 'días');
}

/** `41 años, mujer`; a los menores, `3 años, femenino`. */
export function ageSexText({ dateOfBirth, sex }: Pick<PatientSummary, 'dateOfBirth' | 'sex'>): string {
  const minor = isMinor(dateOfBirth, new Date().toISOString().slice(0, 10));
  const words = { FEMALE: minor ? 'femenino' : 'mujer', MALE: minor ? 'masculino' : 'hombre', OTHER: 'otro sexo' };
  return `${ageText(dateOfBirth)}, ${words[sex]}`;
}

/** `41 años, mujer. Expediente 00128` */
export const patientDetail = (patient: Pick<PatientSummary, 'dateOfBirth' | 'sex' | 'recordNumber'>) =>
  `${ageSexText(patient)}. Expediente ${String(patient.recordNumber).padStart(5, '0')}`;

/** Dos letras o más; un número de expediente vale desde una cifra. */
export const canSearchPatients = (query: string) => query.trim().length >= 2 || /^\d$/.test(query.trim());

/** `12` → `Exp. 00012` */
export const formatRecordNumber = (recordNumber: number) => `Exp. ${String(recordNumber).padStart(5, '0')}`;

/** `5512345678` → `55 1234 5678` */
export const formatPhone = (phone: string) => phone.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3');

/** `1990-05-17` → `17 may 1990` (sin desfase de zona horaria). */
export const formatDate = (value: string) =>
  new Date(`${value.slice(0, 10)}T12:00:00Z`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
