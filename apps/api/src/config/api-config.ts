export interface ApiConfig {
  clerkSecretKey:      string;
  /** URL del portal (`APP_URL`); el de cada clínica es su subdominio. Se usa en los enlaces de invitación. */
  appUrl:              string;
  /** Clave compartida con el portal para creerle la IP de la persona. Sin ella, la bitácora guarda la del servidor web. */
  internalApiKey?:     string;
  /** Si está definido, registrar una clínica exige este código (piloto); sin él, el registro es abierto */
  signupAccessCode?:   string;
  /**
   * Orígenes exactos permitidos en el claim `azp` del token de Clerk, además del subdominio de la
   * clínica del request (`https://<slug>.<tenantBaseDomain>`), que siempre se acepta.
   */
  authorizedParties:   string[];
  tenantDatabaseUrl:   string;
  /** Dominio raíz para extraer el subdominio del tenant (p. ej. medicalos.mx o localhost) */
  tenantBaseDomain:    string;
  /** Máximo de PrismaClient de clínicas abiertos a la vez (LRU). Default del registro si no se define */
  tenantDbMaxClients?:      number;
  /** Conexiones del pool de cada PrismaClient de clínica. Default del registro si no se define */
  tenantDbConnectionLimit?: number;
  /** Redis para los límites de uso. Sin él, la API arranca sin límites (con un aviso en el log). */
  redisUrl?:          string;
  rateLimit:          RateLimitConfig;
  /** Almacenamiento de archivos. Sin él, la API arranca con los archivos desactivados (con un aviso en el log). */
  storage?:           StorageConfig;
  /** Cobro de la suscripción. Sin él, los planes se activan a mano (`pnpm db:tenant:plan`). */
  stripe?:            StripeConfig;
  /** Envío de correos a pacientes. Sin él, la API arranca sin recordatorios (con un aviso en el log). */
  email?:             EmailConfig;
}

export interface EmailConfig {
  resendApiKey: string;
  /** Remitente, de un dominio verificado en Resend; el nombre visible es el de la clínica */
  from:         string;
}

export interface StripeConfig {
  secretKey:     string;
  /** Firma de los avisos de Stripe (`/webhooks/stripe`) */
  webhookSecret: string;
}

/** Cualquier servicio compatible con S3 (R2, S3 o el contenedor local). Ver docs/arquitectura/archivos.md */
export interface StorageConfig {
  /** Dirección que también debe alcanzar el navegador: con ella se firman los enlaces */
  endpoint:  string;
  region:    string;
  bucket:    string;
  accessKey: string;
  secretKey: string;
}

/** Peticiones permitidas por minuto. Ver docs/arquitectura/limites-de-uso.md */
export interface RateLimitConfig {
  /** Por usuario: consultas (GET) */
  readPerMinute:   number;
  /** Por usuario: cambios (POST, PATCH, PUT, DELETE) */
  writePerMinute:  number;
  /** Por clínica: endpoints públicos (sin sesión), como el aviso de privacidad */
  publicPerMinute: number;
}

export const RATE_LIMIT_DEFAULTS: RateLimitConfig = {
  readPerMinute:   600,
  writePerMinute:  60,
  publicPerMinute: 120,
};

export const API_CONFIG = Symbol('API_CONFIG');

function requireEnv(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

/** Entero positivo opcional; un valor inválido falla al arrancar en vez de ignorarse. */
function optionalPositiveInt(env: NodeJS.ProcessEnv, key: string): number | undefined {
  const raw = env[key]?.trim();
  if (!raw) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Environment variable ${key} must be a positive integer, got "${raw}"`);
  }
  return value;
}

/** Todo o nada: configurarlo a medias falla al arrancar. `S3_REGION` es opcional (R2 usa `auto`). */
function loadStorageConfig(env: NodeJS.ProcessEnv): StorageConfig | undefined {
  const keys = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY', 'S3_SECRET_KEY'];
  if (keys.every((key) => !env[key]?.trim())) return undefined;
  const [endpoint, bucket, accessKey, secretKey] = keys.map((key) => requireEnv(env, key));
  return { endpoint, bucket, accessKey, secretKey, region: env.S3_REGION?.trim() || 'auto' };
}

/** Todo o nada: con cobro pero sin avisos, una clínica que deja de pagar seguiría activa. */
function loadStripeConfig(env: NodeJS.ProcessEnv): StripeConfig | undefined {
  if (!env.STRIPE_SECRET_KEY?.trim() && !env.STRIPE_WEBHOOK_SECRET?.trim()) return undefined;
  return { secretKey: requireEnv(env, 'STRIPE_SECRET_KEY'), webhookSecret: requireEnv(env, 'STRIPE_WEBHOOK_SECRET') };
}

/** Todo o nada, como el almacenamiento. */
function loadEmailConfig(env: NodeJS.ProcessEnv): EmailConfig | undefined {
  if (!env.RESEND_API_KEY?.trim() && !env.EMAIL_FROM?.trim()) return undefined;
  const from = requireEnv(env, 'EMAIL_FROM');
  if (!/^[^\s@<>]+@[^\s@<>]+$/.test(from)) throw new Error('Environment variable EMAIL_FROM must be a plain email address');
  return { resendApiKey: requireEnv(env, 'RESEND_API_KEY'), from };
}

/** Falla al arrancar si falta configuración crítica, en vez de fallar en el primer request. */
export function loadApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const appUrl = env.APP_URL?.trim() || 'http://localhost:3000';
  return {
    clerkSecretKey:    requireEnv(env, 'CLERK_SECRET_KEY'),
    appUrl,
    internalApiKey:    env.INTERNAL_API_KEY?.trim() || undefined,
    signupAccessCode:  env.SIGNUP_ACCESS_CODE?.trim() || undefined,
    authorizedParties: (env.CLERK_AUTHORIZED_PARTIES?.trim() || appUrl)
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    tenantDatabaseUrl: requireEnv(env, 'TENANT_DATABASE_URL'),
    tenantBaseDomain:  env.TENANT_BASE_DOMAIN?.trim() || 'localhost',
    tenantDbMaxClients:      optionalPositiveInt(env, 'TENANT_DB_MAX_CLIENTS'),
    tenantDbConnectionLimit: optionalPositiveInt(env, 'TENANT_DB_CONNECTION_LIMIT'),
    redisUrl:                env.REDIS_URL?.trim() || undefined,
    storage:                 loadStorageConfig(env),
    stripe:                  loadStripeConfig(env),
    email:                   loadEmailConfig(env),
    rateLimit: {
      readPerMinute:   optionalPositiveInt(env, 'RATE_LIMIT_READ_PER_MINUTE')   ?? RATE_LIMIT_DEFAULTS.readPerMinute,
      writePerMinute:  optionalPositiveInt(env, 'RATE_LIMIT_WRITE_PER_MINUTE')  ?? RATE_LIMIT_DEFAULTS.writePerMinute,
      publicPerMinute: optionalPositiveInt(env, 'RATE_LIMIT_PUBLIC_PER_MINUTE') ?? RATE_LIMIT_DEFAULTS.publicPerMinute,
    },
  };
}
