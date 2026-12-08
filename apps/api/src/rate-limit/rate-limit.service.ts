import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

export interface RateLimitResult {
  allowed:   boolean;
  limit:     number;
  remaining: number;
  /** Milisegundos hasta que se reinicia la ventana */
  resetMs:   number;
}

/** Lo mínimo que se usa de Redis; permite probar el servicio sin un servidor. */
export interface RateLimitStore {
  eval(script: string, numKeys: number, ...args: (string | number)[]): Promise<unknown>;
  quit(): Promise<unknown>;
}

export const RATE_LIMIT_STORE = Symbol('RATE_LIMIT_STORE');

/**
 * Ventana fija atómica: incrementa el contador y, si es el primero de la ventana, le pone
 * caducidad. Devuelve el conteo y los milisegundos que le quedan a la ventana.
 */
const HIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
return { count, ttl }
`;

const ERROR_LOG_INTERVAL_MS = 60_000;

/**
 * Contadores de uso en Redis, compartidos por todas las instancias de la API.
 *
 * Si Redis no está configurado o falla, **deja pasar** la petición: en un consultorio es peor
 * bloquear la agenda que dejar de limitar unos minutos. Los errores se registran como mucho una
 * vez por minuto para no inundar el log.
 */
@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly logger = new Logger(RateLimitService.name);
  private lastErrorLoggedAt = 0;

  constructor(@Inject(RATE_LIMIT_STORE) private readonly store: RateLimitStore | null) {
    if (!store) this.logger.warn('REDIS_URL no está configurado: la API corre sin límites de uso');
  }

  get enabled(): boolean {
    return this.store !== null;
  }

  async hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult | null> {
    if (!this.store) return null;
    try {
      const [count, ttl] = (await this.store.eval(HIT_SCRIPT, 1, key, windowMs)) as [number, number];
      return {
        allowed:   count <= limit,
        limit,
        remaining: Math.max(0, limit - count),
        resetMs:   ttl,
      };
    } catch (error) {
      const now = Date.now();
      if (now - this.lastErrorLoggedAt >= ERROR_LOG_INTERVAL_MS) {
        this.lastErrorLoggedAt = now;
        this.logger.error(`Redis no respondió; se deja pasar sin límite: ${(error as Error).message}`);
      }
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.store?.quit().catch(() => undefined);
  }
}

/** Cliente de Redis pensado para no frenar la API cuando Redis no está disponible. */
export function createRateLimitStore(config: ApiConfig): RateLimitStore | null {
  if (!config.redisUrl) return null;
  const redis = new Redis(config.redisUrl, {
    // Sin cola: si no hay conexión, el comando falla al instante en vez de esperar
    enableOfflineQueue:   false,
    maxRetriesPerRequest: 0,
    commandTimeout:       250,
    connectTimeout:       2_000,
    retryStrategy:        (times) => Math.min(times * 500, 10_000),
  });
  // Sin este listener, ioredis reporta cada reconexión fallida como error no manejado
  redis.on('error', () => undefined);
  return redis;
}

export const rateLimitStoreProvider = {
  provide:    RATE_LIMIT_STORE,
  inject:     [API_CONFIG],
  useFactory: createRateLimitStore,
};
