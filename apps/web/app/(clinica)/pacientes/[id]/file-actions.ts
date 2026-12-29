'use server';

import { revalidatePath } from 'next/cache';
import { filePlacementSchema, fileUploadSchema, patientFileSchema, patientPhotoSchema } from '@medicalos/validations';
import { apiSend } from '@/lib/api-client';
import { attemptUpload, invalidUpload, type UploadResult } from '@/lib/upload-attempt';

const patientPath = (patientId: string) => `/patients/${encodeURIComponent(patientId)}`;

function refresh(patientId: string, encounterId?: string) {
  revalidatePath(`/pacientes/${patientId}`);
  if (encounterId) revalidatePath(`/consultas/${encounterId}`);
}

/** Pide el enlace para subir un archivo; el navegador lo sube directo al almacenamiento. */
export async function requestUpload(patientId: string, input: { contentType: string; size: number }): Promise<UploadResult<{ uploadId: string; url: string }>> {
  const parsed = fileUploadSchema.safeParse(input);
  if (!parsed.success) return invalidUpload(parsed.error.issues);
  return attemptUpload(() => apiSend<{ uploadId: string; url: string }>('POST', `${patientPath(patientId)}/uploads`, parsed.data));
}

export async function addFile(patientId: string, input: { uploadId: string; category: string; name: string; encounterId?: string; tooth?: number }): Promise<UploadResult<{ id: string; visible: boolean }>> {
  const parsed = patientFileSchema.safeParse(input);
  if (!parsed.success) return invalidUpload(parsed.error.issues);
  const result = await attemptUpload(() => apiSend<{ id: string; visible: boolean }>('POST', `${patientPath(patientId)}/files`, parsed.data));
  if (!result.error) refresh(patientId, parsed.data.encounterId);
  return result;
}

/** Lo liga a una consulta o lo saca de ella. `from`: la consulta en que se está, para actualizarla. */
export async function placeFile(patientId: string, fileId: string, input: { encounterId: string | null; tooth?: number | null }, from: string): Promise<{ error?: string }> {
  const parsed = filePlacementSchema.safeParse(input);
  if (!parsed.success) return invalidUpload(parsed.error.issues);
  const { error } = await attemptUpload(() => apiSend<{ id: string }>('PATCH', `${patientPath(patientId)}/files/${encodeURIComponent(fileId)}`, parsed.data));
  if (!error) refresh(patientId, from);
  return { error };
}

export async function removeFile(patientId: string, fileId: string, encounterId?: string): Promise<{ error?: string }> {
  const { error } = await attemptUpload(() => apiSend<{ id: string }>('DELETE', `${patientPath(patientId)}/files/${encodeURIComponent(fileId)}`));
  if (!error) refresh(patientId, encounterId);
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
