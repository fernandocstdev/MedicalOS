export type Sex = 'MALE' | 'FEMALE' | 'OTHER';

export interface PatientSummary {
  id:          string;
  firstName:   string;
  lastName:    string;
  dateOfBirth: string;
  sex:         Sex;
  phone:       string;
}

export interface Patient extends PatientSummary {
  curp:           string | null;
  email:          string | null;
  consentGivenAt: string | null;
  /** Desde cuándo se opone a recibir recordatorios y avisos; null = los acepta */
  remindersOptOutAt: string | null;
  createdAt:      string;
  updatedAt:      string;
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
