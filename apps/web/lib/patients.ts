export type Sex = 'MALE' | 'FEMALE' | 'OTHER';

export interface PatientSummary {
  id:          string;
  firstName:   string;
  lastName:    string;
  dateOfBirth: string;
  sex:         Sex;
  phone:       string;
}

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
  createdAt:      string;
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
  items:    PatientSummary[];
  total:    number;
  page:     number;
  pageSize: number;
}

export const SEX_LABELS: Record<Sex, string> = { FEMALE: 'Femenino', MALE: 'Masculino', OTHER: 'Otro' };

/** Edad en años cumplidos a partir de `AAAA-MM-DD`. */
export function ageFrom(dateOfBirth: string, today = new Date()): number {
  const [year, month, day] = dateOfBirth.split('-').map(Number);
  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
  return age;
}

/** `5512345678` → `55 1234 5678` */
export const formatPhone = (phone: string) => phone.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3');

/** `1990-05-17` → `17 may 1990` (sin desfase de zona horaria). */
export const formatDate = (value: string) =>
  new Date(`${value.slice(0, 10)}T12:00:00Z`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
