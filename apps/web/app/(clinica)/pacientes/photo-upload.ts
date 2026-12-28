import { putFile, UPLOAD_FAILED } from '@/lib/files';
import { requestUpload, savePhoto } from './[id]/file-actions';

const SIZE = 512;

export const PHOTO_UNREADABLE = 'No se pudo leer la imagen. Usa JPG, PNG o WebP.';

/** Recorta al centro y reduce la imagen. Volver a dibujarla también quita los datos ocultos de la foto, como la ubicación. */
export async function squarePhoto(file: File): Promise<Blob | null> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(SIZE, side);
  const context = canvas.getContext('2d');
  if (!context) return null;
  // JPEG no tiene transparencia: sin fondo, saldría negra
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
}

/** Sube la fotografía ya recortada y la deja como la del paciente. */
export async function uploadPhoto(patientId: string, photo: Blob): Promise<{ error?: string }> {
  const target = await requestUpload(patientId, { contentType: photo.type, size: photo.size });
  if (target.error !== undefined) return { error: target.error };
  if (!(await putFile(target.url, photo, photo.type))) return { error: UPLOAD_FAILED };
  return savePhoto(patientId, target.uploadId);
}
