import 'server-only';
import { notFound } from 'next/navigation';
import type { Appointment } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';

export async function loadAppointment(id: string): Promise<Appointment> {
  try {
    return await apiFetch<Appointment>(`/appointments/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}
