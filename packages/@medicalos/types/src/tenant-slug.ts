export const TENANT_SLUG_HEADER = 'x-tenant-slug';

/** Mismo formato que un label DNS: minúsculas, dígitos y guiones, sin guion al inicio/fin. */
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function isValidTenantSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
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
  return slug && isValidTenantSlug(slug) ? slug : null;
}
