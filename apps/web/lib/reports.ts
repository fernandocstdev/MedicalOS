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

/** Con qué se compara un periodo: los mismos días del mes anterior, el mismo tramo del año anterior o los días justo antes. */
export function previousPeriod({ from, to }: Period): Period {
  if (from === to) return { from: shiftDate(from, -7), to: shiftDate(to, -7) }; // Un domingo no se parece a un lunes
  if (!from.endsWith('-01')) {
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
    return { from: shiftDate(from, -days), to: shiftDate(from, -1) };
  }
  const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
  const back   = months > 1 && from.endsWith('-01-01') ? 12 : months;
  const month  = (date: string) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1 - back, 1)).toISOString().slice(0, 7);
  const last   = lastDayOf(month(to));
  // Un mes completo se compara con otro completo, aunque no tengan los mismos días
  return { from: `${month(from)}-01`, to: to === lastDayOf(to) || `${month(to)}${to.slice(7)}` > last ? last : `${month(to)}${to.slice(7)}` };
}

/** Último día del mes de una fecha o de un `2026-12`. */
const lastDayOf = (date: string) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).toISOString().slice(0, 10);

/** `1 al 29 de diciembre de 2026`, sin repetir el mes o el año que comparten; un mes completo es solo `noviembre de 2026` y un año, `2026`. */
export function periodText({ from, to }: Period): string {
  const part = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', { timeZone: 'UTC', ...options });
  const full = (date: string) => part(date, { day: 'numeric', month: 'long', year: 'numeric' });
  if (from === to) return full(from);
  if (from.endsWith('-01-01') && to === `${from.slice(0, 4)}-12-31`) return from.slice(0, 4);
  if (from.slice(0, 7) === to.slice(0, 7)) {
    return from.endsWith('-01') && to === lastDayOf(to) ? part(to, { month: 'long', year: 'numeric' }) : `${part(from, { day: 'numeric' })} al ${full(to)}`;
  }
  return `${from.slice(0, 4) === to.slice(0, 4) ? part(from, { day: 'numeric', month: 'long' }) : full(from)} al ${full(to)}`;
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

/** La serie de un reporte, por día o por mes, para la gráfica de barras. */
export function toBars(series: { period: string; value: number }[], today: string) {
  const month = (period: string, options: Intl.DateTimeFormatOptions) => new Date(`${period}-01T12:00:00Z`).toLocaleDateString('es-MX', { timeZone: 'UTC', ...options });
  // Trece meses repiten el primero: con el año se distinguen
  const repeats = new Set(series.map(({ period }) => period.slice(5))).size < series.length;
  return series.map(({ period, value }) => {
    if (period.length === 7) {
      const now = period === today.slice(0, 7);
      return { value, now, label: month(period, { month: 'short', ...(repeats && { year: '2-digit' }) }), when: `en ${month(period, { month: 'long', year: 'numeric' })}${now ? ', hasta ahora' : ''}` };
    }
    const now = period === today;
    return { value, now, label: now ? 'Hoy' : formatPeriod(period), when: now ? 'hoy, hasta ahora' : `el ${formatPeriod(period)}` };
  });
}

/** `2026-12-08` → `8 dic`; `2026-12` → `dic 2026` */
export function formatPeriod(period: string): string {
  const isMonth = period.length === 7;
  return new Date(`${isMonth ? `${period}-01` : period}T12:00:00Z`)
    .toLocaleDateString('es-MX', { timeZone: 'UTC', month: 'short', ...(isMonth ? { year: 'numeric' } : { day: 'numeric' }) });
}
