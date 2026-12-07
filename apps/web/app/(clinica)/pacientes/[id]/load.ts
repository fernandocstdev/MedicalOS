import 'server-only';
import { notFound } from 'next/navigation';
import { ApiError, apiFetch } from '../../../../lib/api-client';
import type { Patient } from '../../../../lib/patients';

/** Carga la ficha (auditada en la API); 400/404 → página de no encontrado. */
export async function loadPatient(id: string): Promise<Patient> {
  try {
    return await apiFetch<Patient>(`/patients/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}
