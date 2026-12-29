import type { AppointmentStatusName, PaymentMethodName } from '@medicalos/types';
import { calendarDateSchema, reportQuerySchema } from '@medicalos/validations';
import { shiftDate } from './agenda';

/** `GET /reports/income`. Montos en pesos, como texto. */
export interface IncomeReport {
  total:      string;
  refunded:   string;
  /** Por día (`2026-12-08`) o por mes (`2026-12`) */
  series:     { period: string; amount: string }[];
  byMethod:   Record<PaymentMethodName, string>;
  byProvider: { name: string | null; amount: string }[];
  byConcept:  { name: string; quantity: number; amount: string }[];
  receivable: string;
}

/** `GET /reports/activity` */
export interface ActivityReport {
  /** Citas no canceladas por día (por mes si pasa de 31 días), con los vacíos */
  series:       { period: string; appointments: number }[];
  appointments: Record<AppointmentStatusName, number>;
  byProvider:   { name: string; specialty: string; appointments: number; completed: number; cancelled: number; noShow: number }[];
  byService:    { name: string | null; appointments: number }[];
  /** 1 = lunes … 7 = domingo, hora local; solo las horas con citas */
  byHour:       { weekday: number; hour: number; appointments: number }[];
  encounters:   number;
  newPatients:  number;
  patientsSeen: number;
  returning:    number;
}

/** Cada renglón de `GET /reports/payments`. */
export interface PaymentRow {
  folio: number; createdAt: string; kind: 'PAYMENT' | 'REFUND'; chargeFolio: number; patient: string; method: PaymentMethodName;
  amount: string; by: string;
}

/** Consulta sin firmar de quien la atiende (`GET /encounters/drafts`). */
export interface DraftEncounter { id: string; startedAt: string; patient: { firstName: string; lastName: string } }

/** Paciente que atendió hace poco quien pregunta (`GET /encounters/recent-patients`). */
export interface RecentPatient { id: string; firstName: string; lastName: string; lastSeenAt: string }

export interface Period { from: string; to: string }

export function presetPeriods(today: string): ({ label: string } & Period)[] {
  const monthStart   = `${today.slice(0, 7)}-01`;
  const lastMonthEnd = shiftDate(monthStart, -1);
  return [
    { label: 'Hoy',        from: today, to: today },
    { label: 'Este mes',   from: monthStart, to: today },
    { label: 'Mes pasado', from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
    { label: 'Este año',   from: `${today.slice(0, 4)}-01-01`, to: today },
  ];
}

/** Periodo pedido en la URL; si falta o no es válido (con aviso), el mes en curso. */
export function periodOf(params: Record<string, string | string[] | undefined>, today: string): { period: Period; error?: string } {
  const fallback = { from: `${today.slice(0, 7)}-01`, to: today };
  if (params.from === undefined && params.to === undefined) return { period: fallback };
  const parsed = reportQuerySchema.safeParse({ from: params.from, to: params.to });
  if (parsed.success) return { period: parsed.data };
  const badDate = !calendarDateSchema.safeParse(params.from).success || !calendarDateSchema.safeParse(params.to).success;
  return { period: fallback, error: badDate ? 'Escribe ambas fechas.' : `${parsed.error.issues[0].message}.` };
}

/** `2026-12-08` → `8 dic`; `2026-12` → `dic 2026` */
export function formatPeriod(period: string): string {
  const isMonth = period.length === 7;
  return new Date(`${isMonth ? `${period}-01` : period}T12:00:00Z`)
    .toLocaleDateString('es-MX', { timeZone: 'UTC', month: 'short', ...(isMonth ? { year: 'numeric' } : { day: 'numeric' }) });
}
