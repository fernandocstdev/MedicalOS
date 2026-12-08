import { SetMetadata } from '@nestjs/common';

export const SKIP_RATE_LIMIT_KEY = 'rateLimit:skip';

/** Excluye un endpoint de los límites de uso (p. ej. /health, que consulta el balanceador). */
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);
