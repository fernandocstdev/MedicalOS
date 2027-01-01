'use server';

import { revalidatePath } from 'next/cache';
import { patientTagSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';

/** Ejecuta el cambio y devuelve el motivo si la API lo rechaza. */
async function send(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<string | undefined> {
  try {
    await apiSend(method, path, body);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const blocked = blockedMessage(error);
    if (blocked) return blocked;
    if (error.status === 403) return 'Solo un administrador puede cambiar las etiquetas.';
    if (error.status === 404) return 'Ya no existe. Recarga la página.';
    if (error.status === 409) return 'Ya hay una etiqueta con ese nombre';
    throw error;
  }
  revalidatePath('/', 'layout');
}

export async function createTag(name: string): Promise<{ error?: string }> {
  const parsed = patientTagSchema.safeParse({ name });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  return { error: await send('POST', '/patient-tags', parsed.data) };
}

export async function renameTag(id: string, name: string): Promise<{ error?: string }> {
  const parsed = patientTagSchema.safeParse({ name });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  return { error: await send('PATCH', `/patient-tags/${encodeURIComponent(id)}`, parsed.data) };
}

export async function deleteTag(id: string): Promise<{ error?: string }> {
  return { error: await send('DELETE', `/patient-tags/${encodeURIComponent(id)}`) };
}
