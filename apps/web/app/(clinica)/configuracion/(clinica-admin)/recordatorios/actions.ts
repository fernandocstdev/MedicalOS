'use server';

import { revalidatePath } from 'next/cache';
import { reminderSettingsSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';

export interface ReminderFormState {
  values?:    { enabled: boolean; hoursBefore: number };
  formError?: string;
  saved?:     boolean;
}

export async function saveReminders(_prev: ReminderFormState, formData: FormData): Promise<ReminderFormState> {
  const values = { enabled: formData.get('enabled') === 'on', hoursBefore: Number(formData.get('hoursBefore')) };
  const parsed = reminderSettingsSchema.safeParse(values);
  if (!parsed.success) return { values, formError: parsed.error.issues[0].message };

  try {
    await apiSend('PATCH', '/clinic/reminders', parsed.data);
  } catch (error) {
    const blocked = blockedMessage(error);
    if (blocked) return { values, formError: blocked };
    if (error instanceof ApiError && error.status === 403) {
      return { values, formError: 'Solo un administrador puede cambiar los recordatorios.' };
    }
    if (error instanceof ApiError && error.status === 409) {
      return { values, formError: 'No se pueden activar: falta configurar el servicio de correo.' };
    }
    throw error;
  }
  revalidatePath('/configuracion/recordatorios');
  return { values, saved: true };
}
