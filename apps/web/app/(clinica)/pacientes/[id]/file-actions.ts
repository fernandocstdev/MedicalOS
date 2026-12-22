'use server';

import { revalidatePath } from 'next/cache';
import { fileUploadSchema, patientFileSchema, patientPhotoSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';

type Result<T = object> = ({ error: string } & Partial<Record<keyof T, undefined>>) | ({ error?: undefined } & T);

const MESSAGES: Record<string, string> = {
  STORAGE_DISABLED:      'El almacenamiento de archivos no está configurado.',
  UPLOAD_NOT_FOUND:      'El archivo no terminó de subirse. Intenta de nuevo.',
  FILE_TYPE_NOT_ALLOWED: 'El archivo no es un PDF, JPG, PNG o WebP válido.',
  FILE_TOO_LARGE:        'El archivo es demasiado grande.',
};

/** Ejecuta la llamada y devuelve el motivo si la API la rechaza. */
async function attempt<T extends object>(call: () => Promise<T>): Promise<Result<T>> {
  try {
    return await call();
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const code = (error.body as { code?: string } | undefined)?.code;
    if (code && MESSAGES[code]) return { error: MESSAGES[code] };
    const blocked = blockedMessage(error);
    if (blocked) return { error: blocked };
    if (error.status === 403) return { error: 'No tienes permiso para hacer este cambio.' };
    if (error.status === 404) return { error: 'Ya no está disponible. Recarga la página.' };
    throw error;
  }
}

const patientPath = (patientId: string) => `/patients/${encodeURIComponent(patientId)}`;
const invalid = (issues: { message: string }[]) => ({ error: issues[0]?.message ?? 'Revisa el archivo' });

/** Pide el enlace para subir un archivo; el navegador lo sube directo al almacenamiento. */
export async function requestUpload(patientId: string, input: { contentType: string; size: number }): Promise<Result<{ uploadId: string; url: string }>> {
  const parsed = fileUploadSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  return attempt(() => apiSend<{ uploadId: string; url: string }>('POST', `${patientPath(patientId)}/uploads`, parsed.data));
}

export async function addFile(patientId: string, input: { uploadId: string; category: string; name: string }): Promise<Result<{ visible: boolean }>> {
  const parsed = patientFileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const result = await attempt(() => apiSend<{ visible: boolean }>('POST', `${patientPath(patientId)}/files`, parsed.data));
  if (!result.error) revalidatePath(`/pacientes/${patientId}`);
  return result;
}

export async function removeFile(patientId: string, fileId: string): Promise<{ error?: string }> {
  const { error } = await attempt(() => apiSend<{ id: string }>('DELETE', `${patientPath(patientId)}/files/${encodeURIComponent(fileId)}`));
  if (!error) revalidatePath(`/pacientes/${patientId}`);
  return { error };
}

/** Usa como fotografía la imagen ya subida; sin `uploadId`, la quita. */
export async function savePhoto(patientId: string, uploadId: string | null): Promise<{ error?: string }> {
  const path = `${patientPath(patientId)}/photo`;
  const parsed = uploadId === null ? null : patientPhotoSchema.safeParse({ uploadId });
  if (parsed && !parsed.success) return invalid(parsed.error.issues);
  const { error } = await attempt(() => (parsed ? apiSend<{ id: string }>('PUT', path, parsed.data) : apiSend<{ id: string }>('DELETE', path)));
  if (!error) revalidatePath(`/pacientes/${patientId}`);
  return { error };
}
