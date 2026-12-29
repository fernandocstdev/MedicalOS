import type { PatientFileCategoryName } from '@medicalos/types';

/** `GET /patients/:id/files`: solo los que puede ver quien pregunta. */
export interface PatientFile {
  id:          string;
  category:    PatientFileCategoryName;
  name:        string;
  contentType: string;
  sizeBytes:   number;
  createdAt:   string;
  uploadedBy:  { firstName: string; lastName: string };
  canRemove:   boolean;
  /** Consulta a la que pertenece; `null` si es solo de la ficha */
  encounter:   { id: string; date: string; specialty: string } | null;
  /** Pieza dental (FDI) */
  tooth:       number | null;
  /** Consentimiento del que es la versión firmada, u orden de estudios de la que es resultado */
  documentId:  string | null;
}

/** En la copia de datos (ARCO): también los quitados. */
export type FileExport = Pick<PatientFile, 'id' | 'category' | 'name' | 'sizeBytes' | 'createdAt'> & { removedAt: string | null };

export const formatBytes = (bytes: number) =>
  (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}\u00a0KB` : `${(bytes / 1024 / 1024).toFixed(1)}\u00a0MB`);

/** Abre el archivo con un enlace temporal. Usar con `<a>`, no con `Link`: precargarlo quedaría en la bitácora. */
export const fileHref = (patientId: string, fileId: string, download = false) =>
  `/pacientes/${patientId}/archivos/${fileId}${download ? '?descargar=1' : ''}`;

/** Sube el archivo directo al almacenamiento. `fetch` no informa el avance al subir; por eso XHR. */
export function putFile(url: string, file: Blob, contentType: string, onProgress?: (percent: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader('Content-Type', contentType);
    request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100)); };
    request.onload = () => resolve(request.status >= 200 && request.status < 300);
    request.onerror = () => resolve(false);
    request.send(file);
  });
}

export const UPLOAD_FAILED = 'No se pudo subir el archivo. Revisa tu conexión e intenta de nuevo.';
