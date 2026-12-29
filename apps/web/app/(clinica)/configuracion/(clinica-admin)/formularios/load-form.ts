import { notFound } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api-client';
import type { ClinicForm } from '@/lib/clinic-forms';

export async function loadForm(id: string): Promise<ClinicForm> {
  try {
    return await apiFetch<ClinicForm>(`/forms/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}
