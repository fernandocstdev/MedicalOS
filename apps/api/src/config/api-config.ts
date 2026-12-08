export interface ApiConfig {
  clerkSecretKey:      string;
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
}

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

/** Falla al arrancar si falta configuración crítica, en vez de fallar en el primer request. */
export function loadApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const appUrl = env.APP_URL?.trim() || 'http://localhost:3000';
  return {
    clerkSecretKey:    requireEnv(env, 'CLERK_SECRET_KEY'),
    authorizedParties: (env.CLERK_AUTHORIZED_PARTIES?.trim() || appUrl)
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    tenantDatabaseUrl: requireEnv(env, 'TENANT_DATABASE_URL'),
    tenantBaseDomain:  env.TENANT_BASE_DOMAIN?.trim() || 'localhost',
    tenantDbMaxClients:      optionalPositiveInt(env, 'TENANT_DB_MAX_CLIENTS'),
    tenantDbConnectionLimit: optionalPositiveInt(env, 'TENANT_DB_CONNECTION_LIMIT'),
  };
}
