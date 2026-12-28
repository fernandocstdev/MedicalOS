'use server';

import { revalidatePath } from 'next/cache';
import { fileUploadSchema, patientFileSchema, patientPhotoSchema } from '@medicalos/validations';
import { apiSend } from '@/lib/api-client';
import { attemptUpload, invalidUpload, type UploadResult } from '@/lib/upload-attempt';

const patientPath = (patientId: string) => `/patients/${encodeURIComponent(patientId)}`;

/** Pide el enlace para subir un archivo; el navegador lo sube directo al almacenamiento. */
export async function requestUpload(patientId: string, input: { contentType: string; size: number }): Promise<UploadResult<{ uploadId: string; url: string }>> {
  const parsed = fileUploadSchema.safeParse(input);
  if (!parsed.success) return invalidUpload(parsed.error.issues);
  return attemptUpload(() => apiSend<{ uploadId: string; url: string }>('POST', `${patientPath(patientId)}/uploads`, parsed.data));
}

export async function addFile(patientId: string, input: { uploadId: string; category: string; name: string }): Promise<UploadResult<{ visible: boolean }>> {
  const parsed = patientFileSchema.safeParse(input);
  if (!parsed.success) return invalidUpload(parsed.error.issues);
  const result = await attemptUpload(() => apiSend<{ visible: boolean }>('POST', `${patientPath(patientId)}/files`, parsed.data));
  if (!result.error) revalidatePath(`/pacientes/${patientId}`);
  return result;
}

export async function removeFile(patientId: string, fileId: string): Promise<{ error?: string }> {
  const { error } = await attemptUpload(() => apiSend<{ id: string }>('DELETE', `${patientPath(patientId)}/files/${encodeURIComponent(fileId)}`));
  if (!error) revalidatePath(`/pacientes/${patientId}`);
  return { error };
}

/** Usa como fotografía la imagen ya subida; sin `uploadId`, la quita. */
export async function savePhoto(patientId: string, uploadId: string | null): Promise<{ error?: string }> {
  const path = `${patientPath(patientId)}/photo`;
  const parsed = uploadId === null ? null : patientPhotoSchema.safeParse({ uploadId });
  if (parsed && !parsed.success) return invalidUpload(parsed.error.issues);
  const { error } = await attemptUpload(() => (parsed ? apiSend<{ id: string }>('PUT', path, parsed.data) : apiSend<{ id: string }>('DELETE', path)));
  if (!error) revalidatePath(`/pacientes/${patientId}`);
  return { error };
}
