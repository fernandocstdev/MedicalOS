import 'server-only';
import { cache } from 'react';
import type { PaidPeriod, Trial, UserRoleName } from '@medicalos/types';
import { apiFetch } from './api-client';

export interface Me {
  user:   { id: string; email: string; firstName: string; lastName: string; role: UserRoleName; /** Su perfil de médico, si da consulta */ providerId: string | null; /** Su especialidad es dental */ isDentist: boolean };
  tenant: {
    slug: string; name: string; status: string; plan: string; timezone: string;
    /** Prueba gratis con fecha límite; `null` si no aplica */
    trial: Trial | null;
    /** Periodo que pagó por fuera; `null` si paga con Stripe o no vence */
    paidPeriod: PaidPeriod | null;
    /** La prueba o la suscripción terminó: la API rechaza los cambios (402) */
    readOnly: boolean;
  };
}

/** Usuario y clínica del request; memoizado para que layout y páginas no repitan la llamada. */
export const getMe = cache(() => apiFetch<Me>('/me'));
