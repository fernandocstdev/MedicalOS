'use server';

import { redirect } from 'next/navigation';
import { choosePlanSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';

export interface PlanActionState { error?: string }

interface ErrorBody { code?: string; doctors?: number; branches?: number }

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

function errorMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const blocked = blockedMessage(error);
  if (blocked) return blocked;
  const { code, doctors = 0, branches = 0 } = (error.body ?? {}) as ErrorBody;
  switch (code) {
    case 'PLAN_TOO_SMALL': {
      const used = [doctors > 0 && count(doctors, 'médico', 'médicos'), branches > 0 && count(branches, 'sucursal activa', 'sucursales activas')].filter(Boolean);
      return `Ese plan no te alcanza: hoy tienes ${used.join(' y ')}. Elige uno mayor o desactiva lo que ya no uses en Configuración.`;
    }
    case 'SAME_PLAN':       return 'Ya tienes ese plan. Recarga la página.';
    case 'NO_SUBSCRIPTION': return 'Todavía no hay una suscripción. Elige un plan.';
    default:                return error.status >= 500 ? 'No pudimos abrir la página de pago. Intenta de nuevo en unos minutos.' : null;
  }
}

/** Abre la página de Stripe; `redirect` va fuera del `try` porque funciona lanzando un error. */
async function openStripe(path: string, body?: unknown): Promise<PlanActionState> {
  let url: string;
  try {
    ({ url } = await apiSend<{ url: string }>('POST', path, body));
  } catch (error) {
    const message = errorMessage(error);
    if (!message) throw error;
    return { error: message };
  }
  redirect(url);
}

export async function choosePlan(_prev: PlanActionState, formData: FormData): Promise<PlanActionState> {
  const parsed = choosePlanSchema.safeParse({ plan: formData.get('plan'), interval: formData.get('interval') });
  return parsed.success ? openStripe('/subscription/checkout', parsed.data) : { error: parsed.error.issues[0]?.message };
}

export async function openPortal(): Promise<PlanActionState> {
  return openStripe('/subscription/portal');
}
