import 'server-only';
import { notFound } from 'next/navigation';
import { BILLING_READ_ROLES, hasRole } from '@medicalos/types';
import { ApiError, apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';

/** `null` si el rol no ve cobros (el layout ya lo avisa). */
export async function loadBilling<T>(path: string): Promise<T | null> {
  const me = await getMe();
  if (!hasRole(me.user.role, BILLING_READ_ROLES)) return null;
  try {
    return await apiFetch<T>(path);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}
