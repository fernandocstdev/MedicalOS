'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { consentTemplateSchema } from '@medicalos/validations';
import type { ConsentValues } from '@/components/consent-fields';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';

const PAGE = '/configuracion/consentimientos';
export interface ConsentResult { error?: string; fieldErrors?: Record<string, string> }

function failure(error: unknown): ConsentResult {
  if (!(error instanceof ApiError)) throw error;
  const blocked = blockedMessage(error);
  if (blocked) return { error: blocked };
  if (error.status === 403) return { error: 'Solo un administrador puede cambiar los consentimientos.' };
  if (error.status === 404) return { error: 'Ya no existe. Recarga la página.' };
  if (error.status === 409) return { fieldErrors: { title: 'Ya hay un consentimiento con ese título' } };
  throw error;
}

/** Crea el texto, o reemplaza el de `id`. */
export async function saveConsent(id: string | null, values: ConsentValues): Promise<ConsentResult> {
  const parsed = consentTemplateSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const { path, message } of parsed.error.issues) fieldErrors[String(path[0])] ??= message;
    return { error: 'Revisa los campos marcados.', fieldErrors };
  }
  try {
    await apiSend(id ? 'PUT' : 'POST', id ? `/consent-templates/${encodeURIComponent(id)}` : '/consent-templates', parsed.data);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(PAGE, 'layout');
  redirect(PAGE);
}

export async function deleteConsent(id: string): Promise<ConsentResult> {
  try {
    await apiSend('DELETE', `/consent-templates/${encodeURIComponent(id)}`);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(PAGE, 'layout');
  redirect(PAGE);
}
