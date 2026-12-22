/** Prueba gratis y modo de solo lectura de una clínica (compartido por web, API y scripts). */

interface TenantTrial {
  status:      string;
  trialEndsAt: Date | string | null;
  timezone:    string;
}

export interface Trial {
  /** Último día de la prueba, en la zona de la clínica (`AAAA-MM-DD`) */
  endsOn:   string;
  /** Días que quedan; 0 = termina hoy, negativo = ya venció */
  daysLeft: number;
}

const DAY_MS = 86_400_000;

const localDate = (date: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

/**
 * Prueba de la clínica; `null` si no está en prueba o si no tiene fecha límite (altas con el script).
 * Se cuenta por días completos: el último día se puede trabajar hasta la medianoche de la clínica, para
 * que nunca venza a media consulta.
 */
export function trialOf({ status, trialEndsAt, timezone }: TenantTrial, now = new Date()): Trial | null {
  if (status !== 'TRIALING' || !trialEndsAt) return null;
  const endsOn = localDate(new Date(trialEndsAt), timezone);
  return { endsOn, daysLeft: Math.round((Date.parse(endsOn) - Date.parse(localDate(now, timezone))) / DAY_MS) };
}

export type ReadOnlyReason = 'TRIAL_ENDED' | 'SUBSCRIPTION_ENDED';

/**
 * Por qué la clínica está en solo lectura (se consulta y descarga todo, pero no se registra nada nuevo); `null` si
 * puede trabajar. `CANCELLED` es una suscripción que terminó; con un pago pendiente (`PAST_DUE`) se sigue trabajando.
 */
export function readOnlyReason(tenant: TenantTrial, now = new Date()): ReadOnlyReason | null {
  if (tenant.status === 'CANCELLED') return 'SUBSCRIPTION_ENDED';
  const trial = trialOf(tenant, now);
  return trial !== null && trial.daysLeft < 0 ? 'TRIAL_ENDED' : null;
}

export const isReadOnly = (tenant: TenantTrial, now = new Date()): boolean => readOnlyReason(tenant, now) !== null;

export const PLAN_LABELS: Record<'STARTER' | 'CLINICA' | 'PRO', string> = { STARTER: 'Starter', CLINICA: 'Clínica', PRO: 'Pro' };
