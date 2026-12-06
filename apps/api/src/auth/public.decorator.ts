import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'auth:isPublic';

/** Marca un endpoint como accesible sin sesión ni tenant (p. ej. /health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
