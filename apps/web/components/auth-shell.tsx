import { CheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo, LogoMark } from '@/components/logo';
import { cn } from '@/lib/utils';

/** Ancho del contenido y dónde empieza: lo corto, cerca del centro de la pantalla; los pasos, arriba. */
const SIZES = {
  access: 'max-w-85 lg:pt-[max(0rem,calc(50svh-16.25rem))]',
  list:   'max-w-100 lg:pt-[max(0rem,calc(50svh-16.25rem))]',
  form:   'max-w-105 lg:pt-[max(0rem,calc(50svh-20.5rem))]',
  step:   'max-w-125',
};

interface Props {
  size?:    keyof typeof SIZES;
  /** Lo que va sobre el fondo en lugar del símbolo; no se ve en tablet ni móvil */
  side?:    ReactNode;
  /** A la derecha del logo */
  action?:  ReactNode;
  children: ReactNode;
}

/**
 * Marco de todo lo que pasa antes de entrar a la clínica (acceso, registro y configuración inicial): la marca o una
 * vista previa sobre el fondo y, a la derecha, lo que se hace en un panel. En tablet y móvil, el logo arriba del panel.
 */
export function AuthShell({ size = 'access', side, action, children }: Props) {
  return (
    <div className="flex min-h-svh flex-col bg-background lg:grid lg:grid-cols-[1fr_1.2fr] lg:p-2.5">
      <header className="relative flex min-w-0 flex-col overflow-hidden px-5 py-3 lg:sticky lg:top-2.5 lg:h-[calc(100svh-1.25rem)] lg:px-4.5 lg:py-4">
        {!side && (
          <div aria-hidden className="absolute top-1/2 left-1/2 size-33 -translate-1/2 max-lg:hidden">
            <Guides />
            <LogoMark className="relative size-full" />
          </div>
        )}
        <div className="relative flex min-h-9 items-center justify-between gap-3">
          <Logo className="[&>svg:first-child]:size-7 [&>svg:last-child]:h-3.5 lg:[&>svg:first-child]:size-5.5 lg:[&>svg:last-child]:h-[11px]" />
          {action && <div className="-mr-2.5 flex items-center">{action}</div>}
        </div>
        {side && <div aria-hidden className="flex min-h-0 flex-1 items-center justify-center px-3 py-6 max-lg:hidden">{side}</div>}
        <p className="relative mt-auto text-xs text-muted-foreground max-lg:hidden">© {new Date().getFullYear()} Medical OS</p>
      </header>
      <main className="relative flex min-w-0 flex-1 flex-col rounded-t-2xl bg-panel px-5 pt-7 pb-8 shadow-panel sm:px-10 lg:rounded-2xl lg:py-10">
        <div className={cn('mx-auto flex w-full flex-1 flex-col', SIZES[size])}>{children}</div>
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

/** Título y para qué es la pantalla. `done`: lo que se pedía ya quedó. */
export function AuthHeading({ title, description, done = false }: { title: string; description: string; done?: boolean }) {
  return (
    <div className="mb-6">
      {done && (
        <span aria-hidden className="mb-5 flex size-9 items-center justify-center rounded-full bg-status-success-soft text-status-success">
          <CheckIcon className="size-4.5" strokeWidth={2} />
        </span>
      )}
      <h1 className="text-2xl font-semibold tracking-[-0.02em] text-balance wrap-anywhere">{title}</h1>
      <p className="mt-1 text-pretty text-muted-foreground">{description}</p>
    </div>
  );
}
