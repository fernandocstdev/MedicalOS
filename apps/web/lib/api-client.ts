import 'server-only';
import { auth } from '@clerk/nextjs/server';
import { headers } from 'next/headers';
import { CLIENT_IP_HEADER, INTERNAL_KEY_HEADER, resolveTenantSlug, TENANT_SLUG_HEADER } from '@medicalos/types';
import { clientIp } from './client-ip';

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly body?: unknown) {
    super(message);
  }
}

export const RATE_LIMITED_MESSAGE = 'Se hicieron demasiadas solicitudes seguidas. Espera un minuto e intenta de nuevo.';

const readOnlyMessage = (code?: string) =>
  `${code === 'SUBSCRIPTION_ENDED' ? 'La suscripción' : 'La prueba gratis'} terminó y la clínica está en solo lectura, así que no se guardó. Un administrador puede contratar un plan en Configuración → Plan.`;

/** Rechazos que no dependen de lo que se envió: demasiadas solicitudes (429) o clínica en solo lectura (402). */
export function blockedMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 429) return RATE_LIMITED_MESSAGE;
  return error.status === 402 ? readOnlyMessage((error.body as { code?: string } | undefined)?.code) : null;
}

function apiBaseUrl(): string {
  const url = process.env.API_URL;
  if (!url) throw new Error('Missing required environment variable: API_URL');
  return url;
}

/**
 * El slug de la clínica sale del subdominio con el que se abrió el portal.
 * Se prefiere `x-forwarded-host`: al renderizar el destino de un `redirect()` dentro de un
 * Server Action, Next reescribe `host` sin subdominio y conserva el original en ese header
 * (también es el host real detrás de un proxy). Falsificarlo no da acceso: la API autoriza
 * con la organización del token de Clerk, el slug solo selecciona el tenant.
 */
async function currentTenantSlug(): Promise<string | null> {
  const h    = await headers();
  const host = h.get('x-forwarded-host')?.split(',')[0]?.trim() || h.get('host') || undefined;
  return resolveTenantSlug(undefined, host, process.env.TENANT_BASE_DOMAIN ?? 'localhost');
}

/** La IP de la persona, para la bitácora: la API ve la conexión de este servidor, no la suya. */
async function clientIpHeaders(): Promise<Record<string, string>> {
  const key = process.env.INTERNAL_API_KEY?.trim();
  const ip  = key ? clientIp(await headers()) : undefined;
  return key && ip ? { [CLIENT_IP_HEADER]: ip, [INTERNAL_KEY_HEADER]: key } : {};
}

/** El portal se abrió sin subdominio de clínica (`localhost:3000`, `medicalos.mx`): la cuenta, no una clínica. */
export async function isRootPortal(): Promise<boolean> {
  return (await currentTenantSlug()) === null;
}

/** Llamada server-side a la API con el token de Clerk y el tenant del request actual. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const tenantSlug = await currentTenantSlug();
  if (!tenantSlug) throw new ApiError(404, 'Tenant not specified');
  return authorizedFetch<T>(path, init, { [TENANT_SLUG_HEADER]: tenantSlug });
}

/**
 * Llamada server-side a los endpoints de la cuenta (`/account/*`, `@SessionOnly()` en la API):
 * con el token de Clerk y sin clínica. Solo desde el portal raíz, cuyo origen acepta la API.
 */
export function accountFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return authorizedFetch<T>(path, init, {});
}

/** Atajo de `accountFetch` para enviar JSON. */
export function accountSend<T>(method: 'POST' | 'PATCH', path: string, body: unknown): Promise<T> {
  return accountFetch<T>(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

async function authorizedFetch<T>(path: string, init: RequestInit, extraHeaders: Record<string, string>): Promise<T> {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) throw new ApiError(401, 'No active session');

  const response = await fetch(new URL(path, apiBaseUrl()), {
    ...init,
    cache: 'no-store',
    headers: {
      ...init.headers,
      ...extraHeaders,
      ...(await clientIpHeaders()),
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new ApiError(response.status, `API ${path} responded ${response.status}`, body);
  }
  // 204 (p. ej. al cancelar una invitación) no trae cuerpo
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

/**
 * Llamada server-side a un endpoint `@Public()` de la API: solo el tenant, sin token.
 * Para páginas que ve alguien sin cuenta (el paciente), como el aviso de privacidad.
 */
export async function apiFetchPublic<T>(path: string): Promise<T> {
  const tenantSlug = await currentTenantSlug();
  if (!tenantSlug) throw new ApiError(404, 'Tenant not specified');

  const response = await fetch(new URL(path, apiBaseUrl()), {
    cache:   'no-store',
    headers: { [TENANT_SLUG_HEADER]: tenantSlug },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new ApiError(response.status, `API ${path} responded ${response.status}`, body);
  }
  return response.json() as Promise<T>;
}

/** Atajo para enviar JSON (POST/PATCH/PUT/DELETE). */
export function apiSend<T>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body:    body === undefined ? undefined : JSON.stringify(body),
  });
}
