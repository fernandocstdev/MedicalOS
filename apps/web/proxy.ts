import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { SESSION_EXPIRED_HEADER } from '@/lib/session-expired';

// El aviso de privacidad lo consulta el paciente, sin cuenta; la invitación la abre quien aún no la tiene
const isPublicRoute = createRouteMatcher(['/sign-in(.*)', '/sign-up(.*)', '/aviso-de-privacidad', '/invitacion']);

/** Vigencia mínima del token para empezar un guardado. */
const ACTION_MARGIN_MS = 5000;

export default clerkMiddleware(async (auth, request) => {
  if (isPublicRoute(request)) return;
  // El token dura un minuto y puede vencer entre que se guarda algo y se pide la página siguiente. Si a esa petición
  // interna de Next se le manda a iniciar sesión, dibuja ese formulario en la dirección de destino. Con un 401 carga
  // la página completa, que renueva el token o, si de verdad no hay sesión, lleva a iniciarla. Un guardado se repite
  // con el token renovado (`instrumentation-client.ts`).
  const isPageLoad = request.headers.get('accept')?.includes('text/html');
  if (!isPageLoad) {
    const { isAuthenticated, sessionClaims } = await auth();
    // A un guardado se le pide margen: si el token vence a la mitad, la API lo rechazaría con parte ya guardada
    const expiresSoon = request.headers.has('next-action') && Number(sessionClaims?.exp) * 1000 - Date.now() < ACTION_MARGIN_MS;
    if (!isAuthenticated || expiresSoon) return new Response(null, { status: 401, headers: { [SESSION_EXPIRED_HEADER]: '1' } });
  }
  await auth.protect();
  // Nuestras pantallas, no las alojadas de Clerk; relativas, para quedarse en el subdominio de la clínica
}, { signInUrl: '/sign-in', signUpUrl: '/sign-up' });

export const config = {
  matcher: [
    // Todo excepto internos de Next y archivos estáticos
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/api(.*)',
  ],
};
