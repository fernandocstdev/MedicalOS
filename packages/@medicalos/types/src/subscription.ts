import type { BillingInterval } from './index';

/** Prueba gratis, periodo pagado y modo de solo lectura de una clínica (compartido por web, API y scripts). */

interface TenantTrial {
  status:      string;
  trialEndsAt: Date | string | null;
  /** Fecha sin hora: medianoche UTC del último día pagado */
  paidUntil:   Date | null;
  timezone:    string;
}

export interface Trial {
  /** Último día de la prueba, en la zona de la clínica (`AAAA-MM-DD`) */
  endsOn:   string;
  /** Días que quedan; 0 = termina hoy, negativo = ya venció */
  daysLeft: number;
}

const DAY_MS = 86_400_000;

/** Días para renovar un pago hecho por fuera antes de quedar en solo lectura: una transferencia puede tardar. */
export const PAYMENT_GRACE_DAYS = 5;

export interface PaidPeriod {
  /** Último día pagado (`AAAA-MM-DD`) */
  paidUntil:   string;
  /** Días que quedan; 0 = termina hoy, negativo = ya venció */
  daysLeft:    number;
  /** Último día para renovar antes de quedar en solo lectura */
  graceEndsOn: string;
}

const isoDay  = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (day: string, days: number) => isoDay(new Date(Date.parse(day) + days * DAY_MS));

const localDate = (date: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

/**
 * Prueba de la clínica; `null` si no está en prueba o si no tiene fecha límite (altas con el script).
 * Se cuenta por días completos: el último día se puede trabajar hasta la medianoche de la clínica, para
 * que nunca venza a media consulta.
 */
export function trialOf({ status, trialEndsAt, timezone }: TenantTrial, now = new Date()): Trial | null {
  if (status !== 'TRIALING' || !trialEndsAt) return null;
  const endsOn = localDate(new Date(trialEndsAt), timezone);
  return { endsOn, daysLeft: daysUntil(endsOn, timezone, now) };
}

const daysUntil = (day: string, timezone: string, now: Date) => Math.round((Date.parse(day) - Date.parse(localDate(now, timezone))) / DAY_MS);

/** Periodo pagado por fuera (transferencia, efectivo…); `null` si paga con Stripe o se activó sin vencimiento. */
export function paidPeriodOf({ status, paidUntil, timezone }: TenantTrial, now = new Date()): PaidPeriod | null {
  if (status !== 'ACTIVE' || !paidUntil) return null;
  const day = isoDay(paidUntil);
  return { paidUntil: day, daysLeft: daysUntil(day, timezone, now), graceEndsOn: addDays(day, PAYMENT_GRACE_DAYS) };
}

/** Un mes o un año después. El fin de mes sigue siendo fin de mes: pagar el 31 de enero no recorta los meses siguientes. */
function addPeriod(day: string, interval: BillingInterval): string {
  const [year, month, date] = day.split('-').map(Number);
  const months  = month - 1 + (interval === 'year' ? 12 : 1);
  const lastDay = (index: number) => new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const target  = date === lastDay(month - 1) ? lastDay(months) : Math.min(date, lastDay(months));
  return isoDay(new Date(Date.UTC(year, months, target)));
}

/**
 * Hasta qué día cubre un pago recibido hoy. Continúa desde lo que la clínica ya tenía (prueba o periodo, también en los
 * días de tolerancia), para no regalar ni quitar días; si ya estaba en solo lectura, cuenta desde hoy.
 */
export function paidUntilAfter(tenant: TenantTrial, interval: BillingInterval, now = new Date()): string {
  const current = readOnlyReason(tenant, now) ? null : trialOf(tenant, now)?.endsOn ?? paidPeriodOf(tenant, now)?.paidUntil;
  return addPeriod(current ?? localDate(now, tenant.timezone), interval);
}

export type ReadOnlyReason = 'TRIAL_ENDED' | 'SUBSCRIPTION_ENDED';

/**
 * Por qué la clínica está en solo lectura (se consulta y descarga todo, pero no se registra nada nuevo); `null` si
 * puede trabajar. `CANCELLED` es una suscripción que terminó; con un pago pendiente (`PAST_DUE`, o los días de
 * tolerancia de un pago por fuera) se sigue trabajando.
 */
export function readOnlyReason(tenant: TenantTrial, now = new Date()): ReadOnlyReason | null {
  if (tenant.status === 'CANCELLED') return 'SUBSCRIPTION_ENDED';
  const paid = paidPeriodOf(tenant, now);
  if (paid && paid.daysLeft < -PAYMENT_GRACE_DAYS) return 'SUBSCRIPTION_ENDED';
  const trial = trialOf(tenant, now);
  return trial !== null && trial.daysLeft < 0 ? 'TRIAL_ENDED' : null;
}

export const isReadOnly = (tenant: TenantTrial, now = new Date()): boolean => readOnlyReason(tenant, now) !== null;

export const PLAN_LABELS: Record<'STARTER' | 'CLINICA' | 'PRO', string> = { STARTER: 'Starter', CLINICA: 'Clínica', PRO: 'Pro' };
