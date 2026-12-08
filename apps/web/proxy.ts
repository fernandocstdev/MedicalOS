import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

// El aviso de privacidad lo consulta el paciente, sin cuenta
const isPublicRoute = createRouteMatcher(['/sign-in(.*)', '/sign-up(.*)', '/aviso-de-privacidad']);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Todo excepto internos de Next y archivos estáticos
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
