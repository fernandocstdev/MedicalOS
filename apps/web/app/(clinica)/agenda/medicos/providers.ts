import { cache } from 'react';
import type { ProviderListItem } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';

/** Médicos con su estatus: los usan la lista y el médico abierto, con una sola consulta por carga. */
export const getProviders = cache(() => apiFetch<ProviderListItem[]>('/providers'));
