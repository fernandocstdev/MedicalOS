import type { ReactNode } from 'react';
import { Logo, LogoMark } from '@/components/logo';

/**
 * Marco de las pantallas de acceso (entrar, crear cuenta, invitación, clínicas): la marca sobre el fondo y, a la
 * derecha, el contenido en un panel. En tablet y móvil, solo el logo arriba del panel.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-background p-2 sm:p-3 lg:grid lg:grid-cols-2">
      <header className="relative flex flex-col overflow-hidden px-3 py-3 lg:sticky lg:top-3 lg:h-[calc(100svh-1.5rem)] lg:p-5">
        <Logo />
        <div aria-hidden className="absolute top-1/2 left-1/2 size-60 -translate-1/2 max-lg:hidden xl:size-72">
          <Guides />
          <LogoMark className="relative size-full" />
        </div>
        <p className="mt-auto text-xs text-muted-foreground max-lg:hidden">© {new Date().getFullYear()} Medical OS</p>
      </header>
      <main className="relative flex min-w-0 flex-1 flex-col rounded-3xl border bg-panel px-5 py-8 sm:px-10 lg:px-12 lg:py-10">
        {children}
      </main>
    </div>
  );
}

/** Los ejes y la diagonal del símbolo, prolongados hasta la orilla. Mismas coordenadas que `LogoMark`. */
function Guides() {
  return (
    <svg viewBox="146 294 381 381" stroke="currentColor" className="pointer-events-none absolute inset-0 overflow-visible text-sidebar-branch/60">
      {['M339-3000V4000', 'M-3000 484H4000', 'M-2968 3514 3698-2546'].map((d) => <path key={d} d={d} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

/** Título de una pantalla de acceso que no dibuja Clerk. */
export function AuthHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-10">
      <h1 className="text-4xl leading-tight font-medium tracking-[-0.04em] text-balance sm:text-5xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
