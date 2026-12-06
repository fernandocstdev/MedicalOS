import 'server-only';
import { auth } from '@clerk/nextjs/server';
import { headers } from 'next/headers';
import { resolveTenantSlug, TENANT_SLUG_HEADER } from '@medicalos/types';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function apiBaseUrl(): string {
  const url = process.env.API_URL;
  if (!url) throw new Error('Missing required environment variable: API_URL');
  return url;
}

/** El slug de la clínica sale del subdominio con el que se abrió el portal. */
async function currentTenantSlug(): Promise<string | null> {
  const host = (await headers()).get('host') ?? undefined;
  return resolveTenantSlug(undefined, host, process.env.TENANT_BASE_DOMAIN ?? 'localhost');
}

/** Llamada server-side a la API con el token de Clerk y el tenant del request actual. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const [{ getToken }, tenantSlug] = await Promise.all([auth(), currentTenantSlug()]);
  const token = await getToken();
  if (!token)      throw new ApiError(401, 'No active session');
  if (!tenantSlug) throw new ApiError(404, 'Tenant not specified');

  const response = await fetch(new URL(path, apiBaseUrl()), {
    ...init,
    cache: 'no-store',
    headers: {
      ...init.headers,
      Authorization:        `Bearer ${token}`,
      [TENANT_SLUG_HEADER]: tenantSlug,
    },
  });
  if (!response.ok) throw new ApiError(response.status, `API ${path} responded ${response.status}`);
  return response.json() as Promise<T>;
}
