import type { UserRoleName } from './roles';

/** Derecho que ejerce el titular de los datos (LFPDPPP). */
export type ArcoRequestTypeName = 'ACCESS' | 'RECTIFICATION' | 'CANCELLATION' | 'OPPOSITION' | 'CONSENT_REVOCATION';
export type ArcoRequestStatusName = 'PENDING' | 'COMPLETED' | 'DENIED';

export const ARCO_REQUEST_TYPE_LABELS: Record<ArcoRequestTypeName, string> = {
  ACCESS:             'Acceso',
  RECTIFICATION:      'Rectificación',
  CANCELLATION:       'Cancelación',
  OPPOSITION:         'Oposición',
  CONSENT_REVOCATION: 'Revocación del consentimiento',
};

export const ARCO_REQUEST_STATUS_LABELS: Record<ArcoRequestStatusName, string> = {
  PENDING:   'Pendiente',
  COMPLETED: 'Atendida',
  DENIED:    'Improcedente',
};

/**
 * Roles que registran y resuelven solicitudes ARCO y exportan los datos de un paciente.
 * Es la función del responsable de datos de la clínica: solo administradores.
 */
export const ARCO_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Días hábiles para comunicar la respuesta al titular, contados desde el día siguiente a recibirla. */
export const ARCO_RESPONSE_BUSINESS_DAYS = 20;

/** Faltando estos días hábiles o menos, una solicitud pendiente se marca como próxima a vencer. */
export const ARCO_DUE_SOON_BUSINESS_DAYS = 5;

/** Fecha `AAAA-MM-DD` ↔ Date a medianoche UTC (solo calendario, sin zona). */
const parse  = (date: string) => new Date(`${date}T00:00:00Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);

/** Enésimo lunes (1 = primero) de un mes; month 0-11. */
function nthMonday(year: number, month: number, n: number): string {
  const first  = new Date(Date.UTC(year, month, 1));
  const offset = (8 - first.getUTCDay()) % 7; // días hasta el primer lunes
  return format(new Date(Date.UTC(year, month, 1 + offset + (n - 1) * 7)));
}

/**
 * Descansos obligatorios de la Ley Federal del Trabajo (art. 74). Es una aproximación: el plazo
 * legal puede descontar otros días inhábiles; la clínica debe confirmarlo con su asesor.
 */
export function mexicanHolidays(year: number): Set<string> {
  const days = [
    `${year}-01-01`,
    nthMonday(year, 1, 1),  // 5 de febrero, primer lunes de febrero
    nthMonday(year, 2, 3),  // 21 de marzo, tercer lunes de marzo
    `${year}-05-01`,
    `${year}-09-16`,
    nthMonday(year, 10, 3), // 20 de noviembre, tercer lunes de noviembre
    `${year}-12-25`,
  ];
  // Transmisión del Poder Ejecutivo Federal: 1 de octubre cada seis años (2024, 2030…)
  if (year >= 2024 && (year - 2024) % 6 === 0) days.push(`${year}-10-01`);
  return new Set(days);
}

export function isBusinessDay(date: string): boolean {
  const day = parse(date).getUTCDay();
  return day !== 0 && day !== 6 && !mexicanHolidays(Number(date.slice(0, 4))).has(date);
}

/** Suma días hábiles a una fecha `AAAA-MM-DD`; el día de partida no cuenta. */
export function addBusinessDays(date: string, days: number): string {
  const current = parse(date);
  let remaining = days;
  while (remaining > 0) {
    current.setUTCDate(current.getUTCDate() + 1);
    if (isBusinessDay(format(current))) remaining -= 1;
  }
  return format(current);
}

/**
 * Días hábiles desde `from` (sin contarlo) hasta `to` (contándolo): los que quedan para una fecha
 * límite. 0 si no queda ninguno (vence hoy); negativo si `to` ya pasó.
 */
export function businessDaysBetween(from: string, to: string): number {
  if (to < from) return -businessDaysBetween(to, from);
  let count = 0;
  const current = parse(from);
  while (format(current) < to) {
    current.setUTCDate(current.getUTCDate() + 1);
    if (isBusinessDay(format(current))) count += 1;
  }
  return count;
}

/** Fecha límite de respuesta de una solicitud recibida en `receivedOn`. */
export const arcoDueDate = (receivedOn: string) => addBusinessDays(receivedOn, ARCO_RESPONSE_BUSINESS_DAYS);
