export interface ApiConfig {
  clerkSecretKey:      string;
  /** Orígenes permitidos en el claim `azp` del token de Clerk */
  authorizedParties:   string[];
  tenantDatabaseUrl:   string;
  /** Dominio raíz para extraer el subdominio del tenant (p. ej. medicalos.mx o localhost) */
  tenantBaseDomain:    string;
}

export const API_CONFIG = Symbol('API_CONFIG');

function requireEnv(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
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
  };
}
