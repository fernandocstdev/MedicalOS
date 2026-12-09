import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'auth:isPublic';

/** Marca un endpoint como accesible sin sesión ni tenant (p. ej. /health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const IS_SESSION_ONLY_KEY = 'auth:isSessionOnly';

/**
 * Endpoint de la cuenta, fuera de cualquier clínica (portal raíz: registrar una clínica, elegir
 * clínica). Exige una sesión válida de Clerk emitida en un origen configurado (`authorizedParties`),
 * pero no tenant ni organización. El AuthGuard adjunta `request.session`.
 */
export const SessionOnly = () => SetMetadata(IS_SESSION_ONLY_KEY, true);
