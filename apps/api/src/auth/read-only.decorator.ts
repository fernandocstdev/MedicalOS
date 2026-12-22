import { SetMetadata } from '@nestjs/common';

export const ALLOWED_IN_READ_ONLY_KEY = 'auth:allowedInReadOnly';

/**
 * El endpoint escribe, pero sigue disponible con la prueba vencida: obligaciones legales, terminar algo ya
 * empezado, quitar accesos o contratar un plan. Nunca para registrar trabajo nuevo.
 */
export const AllowedInReadOnly = () => SetMetadata(ALLOWED_IN_READ_ONLY_KEY, true);
