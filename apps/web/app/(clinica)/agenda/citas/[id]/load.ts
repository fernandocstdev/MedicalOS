import 'server-only';
import { notFound } from 'next/navigation';
import type { AppointmentDetail } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';

export async function loadAppointment(id: string): Promise<AppointmentDetail> {
  try {
    return await apiFetch<AppointmentDetail>(`/appointments/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}
