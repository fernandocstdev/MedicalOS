import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { hasRole, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { ApiError, apiFetch } from '../../../../lib/api-client';
import type { Patient } from '../../../../lib/patients';
import { getMe } from '../../../../lib/session';

/**
 * Carga la ficha (auditada en la API); 400/404 → página de no encontrado.
 * Un rol sin acceso a fichas (contador) vuelve a la lista en vez de recibir un 403.
 */
export async function loadPatient(id: string): Promise<Patient> {
  const me = await getMe();
  if (!hasRole(me.user.role, PATIENT_RECORD_ROLES)) redirect('/pacientes');
  try {
    return await apiFetch<Patient>(`/patients/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}
