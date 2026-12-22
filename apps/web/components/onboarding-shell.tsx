import { SignOutButton } from '@clerk/nextjs';
import { ArrowLeftIcon, LogOutIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ShellProps {
  /** Columna de la izquierda (arriba en tablet y móvil): los pasos o qué incluye el registro */
  rail:     ReactNode;
  /** Al pie de la columna, sobre "Cerrar sesión"; en tablet y móvil, junto a la marca */
  action?:  ReactNode;
  children: ReactNode;
}

/** Marco del registro y la configuración inicial: la guía sobre el fondo y el paso actual en un panel, como en la app. */
export function OnboardingShell({ rail, action, children }: ShellProps) {
  return (
    <div className="flex min-h-svh flex-col bg-background p-2 sm:p-3 lg:flex-row">
      <header className="grid shrink-0 grid-cols-[1fr_auto] items-center gap-y-3 px-1 pt-1 sm:px-2 pb-3 text-sm lg:sticky lg:top-3 lg:h-[calc(100svh-1.5rem)] lg:w-80 lg:grid-cols-1 lg:grid-rows-[auto_1fr_auto] lg:items-start lg:gap-y-8 lg:overflow-y-auto lg:py-6 lg:pr-5 lg:pl-3">
        <Logo className="min-h-11 lg:min-h-0 lg:px-2.5" />
        <div className="col-span-full row-start-2 min-w-0">{rail}</div>
        <div className="col-start-2 row-start-1 flex items-center lg:col-start-1 lg:row-start-3 lg:-ml-1.5 lg:flex-col lg:items-start">
          {action}
          <SignOutButton redirectUrl="/sign-in">
            <Button variant="ghost"><LogOutIcon aria-hidden strokeWidth={1.75} /><span className="max-sm:sr-only">Cerrar sesión</span></Button>
          </SignOutButton>
        </div>
      </header>
      <main className="min-w-0 flex-1 rounded-3xl border bg-panel px-4 py-8 sm:px-10 lg:py-16">
        <div className="mx-auto w-full max-w-2xl">{children}</div>
      </main>
    </div>
  );
}

/** Ícono en un recuadro. `active`: el paso actual; `done`: ya está listo. */
export function IconTile({ icon: Icon, tone, className }: { icon: LucideIcon; tone?: 'active' | 'done'; className?: string }) {
  return (
    <span aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg border bg-card text-muted-foreground',
      tone === 'active' && 'text-primary', tone === 'done' && 'border-transparent bg-secondary text-accent-foreground', className)}>
      <Icon className="size-[18px]" strokeWidth={1.75} />
    </span>
  );
}

/** Título de un paso: ícono, pregunta o tema, y para qué sirve. */
export function StepHeading({ icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="mb-8">
      <IconTile icon={icon} tone="active" className="mb-5 size-11" />
      <h1 className="text-2xl leading-tight font-medium tracking-[-0.03em] text-balance wrap-anywhere sm:text-[28px]">{title}</h1>
      <p className="mt-2 text-sm text-pretty text-muted-foreground">{description}</p>
    </div>
  );
}

/** Fila al pie de un paso: `nav` (regresar, saltar) y a la derecha el botón principal. */
export function StepActions({ nav, children }: { nav?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t pt-5 [&_[data-slot=button]]:h-10 pointer-coarse:[&_[data-slot=button]]:h-11 max-sm:[&_[data-slot=button]]:px-3.5">
      {nav}{children}
    </div>
  );
}

/** Regresar al paso anterior y avanzar sin guardar. */
export function StepNav({ backHref, backLabel = 'Atrás', skipHref }: { backHref?: string; backLabel?: string; skipHref?: string }) {
  return (
    <>
      <div className="mr-auto">
        {backHref && (
          <Button asChild variant="outline">
            <Link href={backHref}><ArrowLeftIcon aria-hidden strokeWidth={1.75} /><span className="max-sm:sr-only">{backLabel}</span></Link>
          </Button>
        )}
      </div>
      {skipHref && <Button asChild variant="ghost"><Link href={skipHref}><span>Saltar<span className="max-sm:hidden"> este paso</span></span></Link></Button>}
    </>
  );
}
