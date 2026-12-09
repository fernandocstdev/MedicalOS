export const TENANT_SLUG_HEADER = 'x-tenant-slug';

/** Mismo formato que un label DNS: minúsculas, dígitos y guiones, sin guion al inicio/fin. */
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function isValidTenantSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

/**
 * Subdominios técnicos que nunca pueden ser una clínica: la API vive en `api.<dominio>`,
 * el sitio público en `www`, etc. Agregar aquí cualquier subdominio nuevo de infraestructura
 * ANTES de publicarlo, para que ninguna clínica pueda ocuparlo.
 */
export const RESERVED_TENANT_SLUGS: readonly string[] = Object.freeze([
  'admin', 'api', 'app', 'assets', 'auth', 'billing', 'blog', 'cdn', 'clerk', 'dashboard',
  'dev', 'docs', 'ftp', 'help', 'imap', 'localhost', 'mail', 'medicalos', 'ns1', 'ns2',
  'pop', 'portal', 'preview', 'qa', 'smtp', 'staging', 'static', 'status', 'support',
  'test', 'webmail', 'www',
]);

const RESERVED_SET = new Set(RESERVED_TENANT_SLUGS);

export function isReservedTenantSlug(slug: string): boolean {
  return RESERVED_SET.has(slug.trim().toLowerCase());
}

/** Un slug que puede asignarse a una clínica nueva: formato válido y no reservado. */
export function isAssignableTenantSlug(slug: string): boolean {
  return isValidTenantSlug(slug) && !isReservedTenantSlug(slug);
}

/** Extrae el subdominio inmediato bajo `baseDomain` (clinicaabc.medicalos.mx → clinicaabc). */
export function slugFromHost(host: string | undefined, baseDomain: string): string | null {
  if (!host) return null;
  const hostname = host.split(':')[0]!.toLowerCase();
  const suffix   = `.${baseDomain.toLowerCase()}`;
  if (!hostname.endsWith(suffix)) return null;
  const subdomain = hostname.slice(0, -suffix.length);
  return subdomain.includes('.') ? null : subdomain || null;
}

/**
 * Resuelve el slug del tenant: header explícito (lo envía el portal web, cuyo subdominio
 * es el de la clínica) o, si no viene, el subdominio del host de la API.
 * El slug solo selecciona el tenant; la autorización real la hace el AuthGuard
 * comparando la organización del token de Clerk.
 */
export function resolveTenantSlug(
  headerValue: string | string[] | undefined,
  host: string | undefined,
  baseDomain: string,
): string | null {
  const header = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  const slug   = header?.trim().toLowerCase() || slugFromHost(host, baseDomain);
  // Un slug reservado (api, www…) nunca es una clínica: p. ej. un request a api.<dominio> sin header
  return slug && isAssignableTenantSlug(slug) ? slug : null;
}

/** Longitud del subdominio que puede elegir una clínica al registrarse. */
export const SIGNUP_SLUG_MIN = 3;
export const SIGNUP_SLUG_MAX = 30;

/**
 * Subdominio sugerido a partir del nombre de la clínica: "Clínica Dental Sonrisa" → "clinica-dental-sonrisa".
 * Quita acentos y signos, junta con guiones y recorta; puede quedar vacío o corto (la persona lo ajusta).
 */
export function suggestTenantSlug(name: string): string {
  return name
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SIGNUP_SLUG_MAX)
    .replace(/-+$/, '');
}
