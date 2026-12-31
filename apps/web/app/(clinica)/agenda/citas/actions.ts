'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAppointmentSchema, updateAppointmentSchema, updateAppointmentStatusSchema } from '@medicalos/validations';
import type { AppointmentStatusName } from '@medicalos/types';
import type { Appointment, Availability, ProviderCalendar, ProviderDetail } from '@/lib/agenda';
import { ApiError, apiFetch, apiSend, blockedMessage } from '@/lib/api-client';

/** Mensajes para los conflictos que devuelve la API al agendar o cambiar el estado. */
const CONFLICT_MESSAGES: Record<string, string> = {
  OUTSIDE_SCHEDULE:   'Ese horario está fuera de la consulta del médico.',
  BLOCKED:            'La agenda del médico está bloqueada en ese horario.',
  SLOT_TAKEN:         'Alguien más acaba de ocupar ese horario. Elige otro.',
  ROOM_TAKEN:         'El consultorio de ese turno ya está ocupado a esa hora por otro médico. Elige otro horario.',
  IN_PAST:            'Ese horario ya pasó. Elige otro.',
  INVALID_TRANSITION: 'La cita cambió de estado mientras tanto. Recarga la página.',
  TOO_EARLY:          'Solo se puede marcar "No asistió" después de la hora de la cita.',
};

function conflictMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const blocked = blockedMessage(error);
  if (blocked) return blocked;
  if (error.status === 409) {
    const code = (error.body as { code?: string } | undefined)?.code ?? '';
    return CONFLICT_MESSAGES[code] ?? 'No se pudo guardar. Revisa los datos e intenta de nuevo.';
  }
  if (error.status === 404) return 'El médico o el paciente ya no está disponible.';
  if (error.status === 403) return 'Tu rol no puede modificar la agenda.';
  return null;
}

export interface AppointmentFormState {
  fieldErrors?:  Record<string, string>;
  formError?:    string;
  /** El horario elegido ya no sirve (lo ocuparon, se bloqueó o ya pasó): hay que recargar los libres. */
  staleSlots?:   boolean;
}

export async function createAppointment(_prev: AppointmentFormState, formData: FormData): Promise<AppointmentFormState> {
  const values = {
    providerId: String(formData.get('providerId') ?? ''),
    patientId:  String(formData.get('patientId') ?? ''),
    startsAt:   String(formData.get('startsAt') ?? ''),
    serviceId:  String(formData.get('serviceId') ?? ''),
    reason:     String(formData.get('reason') ?? ''),
  };
  const parsed = createAppointmentSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }

  let appointment: Appointment;
  try {
    appointment = await apiSend<Appointment>('POST', '/appointments', parsed.data);
  } catch (error) {
    const message = conflictMessage(error);
    if (message) return { formError: message, staleSlots: error instanceof ApiError && error.status === 409 };
    // El servicio se desactivó o el médico dejó de ofrecerlo mientras tanto
    if (error instanceof ApiError && error.status === 400) {
      return { fieldErrors: { serviceId: 'El médico ya no ofrece este servicio. Elige otro.' }, staleSlots: true };
    }
    throw error;
  }
  revalidatePath('/agenda', 'layout');
  revalidatePath(`/pacientes/${appointment.patient.id}`);
  redirect(`/agenda/citas/${appointment.id}`);
}

/** Lo que se puede cambiar de una cita, como texto. */
export type AppointmentValues = Record<'providerId' | 'startsAt' | 'serviceId' | 'reason', string>;

/** Envía solo lo que cambió respecto a `original`, para que la bitácora registre exactamente qué se modificó. */
export async function updateAppointment(
  id: string, original: AppointmentValues, _prev: AppointmentFormState, formData: FormData,
): Promise<AppointmentFormState> {
  const changed = Object.fromEntries((Object.keys(original) as (keyof AppointmentValues)[])
    .map((name) => [name, String(formData.get(name) ?? '').trim()] as const)
    .filter(([name, value]) => value !== original[name].trim()));
  if (Object.keys(changed).length === 0) redirect(`/agenda/citas/${id}`);

  const parsed = updateAppointmentSchema.safeParse(changed);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }
  try {
    await apiSend<Appointment>('PATCH', `/appointments/${encodeURIComponent(id)}`, parsed.data);
  } catch (error) {
    const message = conflictMessage(error);
    if (message) return { formError: message, staleSlots: error instanceof ApiError && error.status === 409 };
    if (error instanceof ApiError && error.status === 400) {
      return { fieldErrors: { serviceId: 'El médico ya no ofrece este servicio. Elige otro.' }, staleSlots: true };
    }
    throw error;
  }
  revalidatePath('/agenda', 'layout');
  revalidatePath('/pacientes', 'layout');
  redirect(`/agenda/citas/${id}`);
}

const UUID = /^[\da-f-]{36}$/i;

/** Cita que se reprograma: su espacio cuenta como libre y, si no cambia médico ni servicio, conserva su duración. */
export interface MovingAppointment { id: string; duration?: number }

/** Espacios libres de un médico en una fecha (con la duración del servicio, si se eligió uno). */
export async function loadSlots(providerId: string, date: string, serviceId = '', moving?: MovingAppointment): Promise<Availability['slots']> {
  if (!UUID.test(providerId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (serviceId && !UUID.test(serviceId))) return [];
  try {
    const availability = await apiFetch<Availability>(
      `/providers/${providerId}/availability?${new URLSearchParams({
        date,
        ...(moving?.duration ? { duration: String(moving.duration) } : serviceId ? { serviceId } : {}),
        ...(moving ? { excludeAppointmentId: moving.id } : {}),
      })}`,
    );
    return availability.slots;
  } catch (error) {
    // Servicio que el médico ya no ofrece, o médico que ya no está: sin espacios hasta que se elija otro
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) return [];
    throw error;
  }
}

/** Días de consulta y bloqueos de un médico. Sin horario si ya no está. */
export async function loadCalendar(providerId: string): Promise<ProviderCalendar> {
  if (!UUID.test(providerId)) return { schedule: [], blocks: [] };
  try {
    const { schedule, blocks } = await apiFetch<ProviderDetail>(`/providers/${providerId}`);
    return {
      schedule: schedule.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
      blocks:   blocks.map(({ startsAt, endsAt }) => ({ startsAt, endsAt })),
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return { schedule: [], blocks: [] };
    throw error;
  }
}

export interface StatusActionState { error?: string }

export async function changeStatus(
  id: string,
  status: Exclude<AppointmentStatusName, 'PENDING'>,
  cancellationReason?: string,
): Promise<StatusActionState> {
  const parsed = updateAppointmentStatusSchema.safeParse({ status, ...(status === 'CANCELLED' ? { cancellationReason } : {}) });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  try {
    await apiSend('PATCH', `/appointments/${id}/status`, parsed.data);
  } catch (error) {
    const message = conflictMessage(error);
    if (message) {
      // TOO_EARLY también aplica a la llegada, que solo se registra el día de la cita
      return { error: status === 'WAITING' && message === CONFLICT_MESSAGES.TOO_EARLY
        ? 'La llegada solo se registra el día de la cita.' : message };
    }
    throw error;
  }
  revalidatePath('/agenda', 'layout');
  revalidatePath('/pacientes', 'layout');
  return {};
}
