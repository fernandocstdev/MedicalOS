'use server';

import { revalidatePath } from 'next/cache';
import { reminderSettingsSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';

export interface ReminderValues { enabled: boolean; hoursBefore: number }

/** Guarda los recordatorios; devuelve el motivo si no se pudo. */
export async function saveReminders(values: ReminderValues): Promise<{ error?: string }> {
  const parsed = reminderSettingsSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  try {
    await apiSend('PATCH', '/clinic/reminders', parsed.data);
  } catch (error) {
    const blocked = blockedMessage(error);
    if (blocked) return { error: blocked };
    if (error instanceof ApiError && error.status === 403) return { error: 'Solo un administrador puede cambiar los recordatorios.' };
    if (error instanceof ApiError && error.status === 409) return { error: 'No se pueden activar: falta configurar el servicio de correo.' };
    throw error;
  }
  revalidatePath('/configuracion/recordatorios');
  return {};
}
