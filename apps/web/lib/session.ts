import 'server-only';
import { cache } from 'react';
import type { UserRoleName } from '@medicalos/types';
import { apiFetch } from './api-client';

export interface Me {
  user:   { id: string; email: string; firstName: string; lastName: string; role: UserRoleName; /** Su perfil de médico, si da consulta */ providerId: string | null };
  tenant: { slug: string; name: string; status: string; plan: string; timezone: string };
}

/** Usuario y clínica del request; memoizado para que layout y páginas no repitan la llamada. */
export const getMe = cache(() => apiFetch<Me>('/me'));
