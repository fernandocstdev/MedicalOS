import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

// El aviso de privacidad lo consulta el paciente, sin cuenta; la invitación la abre quien aún no la tiene
const isPublicRoute = createRouteMatcher(['/sign-in(.*)', '/sign-up(.*)', '/aviso-de-privacidad', '/invitacion']);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
  // Nuestras pantallas, no las alojadas de Clerk; relativas, para quedarse en el subdominio de la clínica
}, { signInUrl: '/sign-in', signUpUrl: '/sign-up' });

export const config = {
  matcher: [
    // Todo excepto internos de Next y archivos estáticos
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/api(.*)',
  ],
};
