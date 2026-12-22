'use client';

import { SignOutButton, useAuth } from '@clerk/nextjs';
import { useEffect, useState } from 'react';
import { AuthHeading } from '@/components/auth-shell';
import { Button } from '@/components/ui/button';

/** Lo que se le da a Clerk para salir por su cuenta, como hace después de iniciar sesión. */
const GRACE_MS = 1500;
/** Un segundo intento tan pronto significa que recargar no lo resolvió. */
const RETRY_MS = 30_000;
const RETRY_KEY = 'signed-in-retry';

/** `redirect_url`, solo si es de este mismo sitio y no regresa a una pantalla de acceso. */
function destination(): string {
  const raw = new URLSearchParams(window.location.search).get('redirect_url');
  const url = raw && URL.canParse(raw, window.location.origin) ? new URL(raw, window.location.origin) : null;
  if (!url || url.origin !== window.location.origin || /^\/sign-(in|up)/.test(url.pathname)) return '/';
  return url.pathname + url.search;
}

/**
 * Salida de las pantallas de acceso para quien ya tiene sesión: ahí Clerk no dibuja su formulario. Se llega cuando
 * el token (dura un minuto) vence justo al navegar: el servidor pide entrar, pero la sesión sigue abierta.
 * Cargar la página completa renueva el token; navegar dentro de la app, no.
 */
export function SignedInFallback() {
  const { isSignedIn } = useAuth();
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    if (!isSignedIn) return;
    const timer = setTimeout(() => {
      if (Date.now() - Number(sessionStorage.getItem(RETRY_KEY)) < RETRY_MS) return setStuck(true);
      sessionStorage.setItem(RETRY_KEY, String(Date.now()));
      window.location.replace(destination());
    }, GRACE_MS);
    return () => clearTimeout(timer);
  }, [isSignedIn]);

  if (!isSignedIn) return null;
  return (
    // Encima del formulario: Clerk aparta su lugar aunque no lo dibuje
    <div className="absolute inset-0 flex flex-col items-center justify-center px-5 sm:px-10 lg:px-12">
      {stuck ? (
        <div className="w-full max-w-2xl">
          <AuthHeading title="No pudimos abrir tu cuenta" description="Tu sesión sigue abierta. Intenta de nuevo o ciérrala y vuelve a entrar." />
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={() => window.location.replace(destination())}>Reintentar</Button>
            <SignOutButton redirectUrl="/sign-in"><Button size="lg" variant="outline">Cerrar sesión</Button></SignOutButton>
          </div>
        </div>
      ) : <p role="status" className="text-sm text-muted-foreground">Abriendo tu cuenta…</p>}
    </div>
  );
}
