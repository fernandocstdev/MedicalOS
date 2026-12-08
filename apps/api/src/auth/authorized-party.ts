import { isAssignableTenantSlug, slugFromHost } from '@medicalos/types';

export interface AuthorizedPartyPolicy {
  /** Orígenes aceptados tal cual (CLERK_AUTHORIZED_PARTIES; por defecto APP_URL) */
  exactOrigins:     readonly string[];
  /** Dominio raíz de las clínicas: se acepta `http(s)://<slug>.<tenantBaseDomain>[:puerto]` */
  tenantBaseDomain: string;
}

/**
 * Valida el claim `azp` (origen donde se emitió el token de Clerk).
 *
 * Se acepta si:
 * - no viene (mismo criterio que Clerk: el claim es opcional), o
 * - coincide exactamente con uno de los orígenes configurados, o
 * - es el origen del subdominio de la clínica del request: `http(s)://<tenantSlug>.<dominio>[:puerto]`.
 *
 * Exigir el subdominio del tenant (y no cualquier clínica) evita que un token emitido en el
 * portal de una clínica se reutilice contra otra.
 */
export function isAuthorizedParty(
  azp: string | null | undefined,
  tenantSlug: string,
  policy: AuthorizedPartyPolicy,
): boolean {
  if (azp === undefined || azp === null) return true;
  if (policy.exactOrigins.includes(azp)) return true;
  return tenantSlugFromOrigin(azp, policy.tenantBaseDomain) === tenantSlug;
}

/** Slug de clínica de un origen `http(s)://<slug>.<dominio>[:puerto]`; null si no es un origen de clínica. */
export function tenantSlugFromOrigin(origin: string, tenantBaseDomain: string): string | null {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  // Solo un origen exacto: sin ruta, query, fragmento ni credenciales, y en minúsculas
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.origin !== origin) return null;

  const slug = slugFromHost(url.host, tenantBaseDomain);
  return slug && isAssignableTenantSlug(slug) ? slug : null;
}
