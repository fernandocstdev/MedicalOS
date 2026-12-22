'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { privacyNoticeSettingsSchema } from '@medicalos/validations';
import { setupHref } from '@/lib/onboarding';
import { ApiError, apiSend, isRateLimited, RATE_LIMITED_MESSAGE } from '@/lib/api-client';

export interface PrivacySettingsState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  saved?:       boolean;
}

const FIELDS = ['legalName', 'privacyAddress', 'privacyEmail', 'privacyPhone'] as const;

function firstErrorPerField(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[String(issue.path[0] ?? '_')] ??= issue.message;
  return errors;
}

export async function savePrivacySettings(_prev: PrivacySettingsState, formData: FormData): Promise<PrivacySettingsState> {
  const values = Object.fromEntries(FIELDS.map((field) => [field, String(formData.get(field) ?? '')]));
  const parsed = privacyNoticeSettingsSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    await apiSend('PATCH', '/clinic/privacy-notice', parsed.data);
  } catch (error) {
    if (isRateLimited(error)) return { values, formError: RATE_LIMITED_MESSAGE };
    if (error instanceof ApiError && error.status === 403) {
      return { values, formError: 'Solo un administrador puede modificar el aviso de privacidad.' };
    }
    if (error instanceof ApiError && error.status === 400) {
      const errors = (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors ?? [];
      return { values, fieldErrors: firstErrorPerField(errors.map((e) => ({ path: [e.path], message: e.message }))) };
    }
    throw error;
  }
  revalidatePath('/configuracion/aviso-de-privacidad');
  return { values, saved: true };
}

/** Configuración inicial: es el último paso. */
export async function savePrivacyInSetup(prev: PrivacySettingsState, formData: FormData): Promise<PrivacySettingsState> {
  const state = await savePrivacySettings(prev, formData);
  if (!state.saved) return state;
  redirect(setupHref('listo'));
}
