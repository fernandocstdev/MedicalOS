'use server';

import { revalidatePath } from 'next/cache';
import { clinicLogoSchema, fileUploadSchema } from '@medicalos/validations';
import { apiSend } from '@/lib/api-client';
import { attemptUpload, invalidUpload, type UploadResult } from '@/lib/upload-attempt';

/** Pide el enlace para subir el logotipo; el navegador lo sube directo al almacenamiento. */
export async function requestLogoUpload(input: { contentType: string; size: number }): Promise<UploadResult<{ uploadId: string; url: string }>> {
  const parsed = fileUploadSchema.safeParse(input);
  if (!parsed.success) return invalidUpload(parsed.error.issues);
  return attemptUpload(() => apiSend<{ uploadId: string; url: string }>('POST', '/clinic/logo/uploads', parsed.data));
}

/** Usa como logotipo la imagen ya subida; sin `uploadId`, lo quita. */
export async function saveLogo(uploadId: string | null): Promise<{ error?: string }> {
  const parsed = uploadId === null ? null : clinicLogoSchema.safeParse({ uploadId });
  if (parsed && !parsed.success) return invalidUpload(parsed.error.issues);
  const { error } = await attemptUpload(() => (parsed
    ? apiSend<{ id: string }>('PUT', '/clinic/logo', parsed.data)
    : apiSend<{ id: string }>('DELETE', '/clinic/logo')));
  if (!error) revalidatePath('/configuracion/documentos');
  return { error };
}
