import { SESSION_EXPIRED_HEADER } from '@/lib/session-expired';

declare global {
  interface Window {
    /** Lo pone Clerk al cargar; solo lo que se usa aquí */
    Clerk?: { session?: { getToken(options: { skipCache: boolean }): Promise<string | null> } | null };
  }
}

/**
 * Guardar (un Server Action) con el token vencido: lo renueva y repite el envío una vez, para no perder lo capturado.
 * No puede guardar doble: `proxy.ts` rechaza la petición antes de que llegue a la acción. Next no ofrece dónde
 * hacerlo, por eso se envuelve `fetch`; cualquier otra petición pasa intacta.
 */
const originalFetch = window.fetch;

window.fetch = async (input, init) => {
  const response = await originalFetch(input, init);
  if (response.status !== 401 || !response.headers.has(SESSION_EXPIRED_HEADER) || !new Headers(init?.headers).has('next-action')) return response;
  // Al renovarlo, Clerk actualiza la cookie que lee el servidor. Sin sesión o sin red no hay nada que repetir
  const token = await window.Clerk?.session?.getToken({ skipCache: true }).catch(() => null);
  return token ? originalFetch(input, init) : response;
};
