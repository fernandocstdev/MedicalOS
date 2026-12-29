import { ApiError, blockedMessage } from '@/lib/api-client';

export type UploadResult<T = object> = ({ error: string } & Partial<Record<keyof T, undefined>>) | ({ error?: undefined } & T);

const MESSAGES: Record<string, string> = {
  STORAGE_DISABLED:      'El almacenamiento de archivos no está configurado.',
  UPLOAD_NOT_FOUND:      'El archivo no terminó de subirse. Intenta de nuevo.',
  FILE_TYPE_NOT_ALLOWED: 'El archivo no es un PDF, JPG, PNG o WebP válido.',
  FILE_TOO_LARGE:        'El archivo es demasiado grande.',
  NOT_CLINICAL:          'Los documentos administrativos van en la ficha, no en una consulta.',
  SIGNED_CONSENT:        'Es la versión firmada de un consentimiento de esa consulta: no se puede sacar.',
  STUDY_RESULT:          'Es el resultado de una orden de estudios. Primero deslígalo desde la orden.',
  NOT_DENTAL:            'La pieza solo se indica en consultas dentales.',
};

/** Ejecuta una llamada de archivos y devuelve el motivo si la API la rechaza. */
export async function attemptUpload<T extends object>(call: () => Promise<T>): Promise<UploadResult<T>> {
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

export const invalidUpload = (issues: { message: string }[]) => ({ error: issues[0]?.message ?? 'Revisa el archivo' });
