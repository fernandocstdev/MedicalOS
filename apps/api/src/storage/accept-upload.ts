import { ConflictException } from '@nestjs/common';
import type { FileContentType } from '@medicalos/types';
import { detectContentType } from './file-type';
import type { StorageService } from './storage.service';

/**
 * - UPLOAD_NOT_FOUND: no se subió nada con ese id, o ya se usó
 * - FILE_TYPE_NOT_ALLOWED: el contenido no es de un formato aceptado
 * - FILE_TOO_LARGE
 */
export type FileConflictCode = 'UPLOAD_NOT_FOUND' | 'FILE_TYPE_NOT_ALLOWED' | 'FILE_TOO_LARGE';

const conflict = (code: FileConflictCode, message: string) => new ConflictException({ code, message });

/** Revisa lo subido, lo copia a su lugar definitivo y borra el temporal. */
export async function acceptUpload(
  storage: StorageService, from: string, to: string, maxBytes: number, allowed?: readonly FileContentType[],
): Promise<{ contentType: FileContentType; size: number }> {
  const object = await storage.inspect(from);
  if (!object) throw conflict('UPLOAD_NOT_FOUND', 'Upload not found');
  const contentType = detectContentType(object.head);
  const problem = object.size > maxBytes ? conflict('FILE_TOO_LARGE', 'The file is too large')
    : !contentType || (allowed && !allowed.includes(contentType)) ? conflict('FILE_TYPE_NOT_ALLOWED', 'File type not allowed')
    : null;
  if (problem || !contentType) {
    await storage.discard(from);
    throw problem;
  }
  if (!(await storage.copy(from, to, { etag: object.etag, contentType }))) throw conflict('UPLOAD_NOT_FOUND', 'Upload not found');
  await storage.discard(from);
  return { contentType, size: object.size };
}

/** Si la base no lo registra, no deja el archivo suelto. */
export async function orDiscard<T>(storage: StorageService, key: string, operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    await storage.discard(key);
    throw error;
  }
}
