'use client';

import { ChevronLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, use, useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface SettingsSection {
  href:   string;
  label:  string;
  /** Cuántos hay; llega después para no retrasar la página. `null` si no se pudo saber */
  count?: Promise<number | null>;
}

const TITLE = 'px-4 pt-5.5 pb-4 text-lg font-semibold tracking-[-0.01em] sm:px-5';

/**
 * Configuración: las secciones a la izquierda y la elegida a la derecha; en pantallas angostas se ve una u otra.
 * `/configuracion` abre la primera en escritorio y solo el menú en pantallas angostas.
 */
export function SettingsPanel({ sections, children }: { sections: SettingsSection[]; children: ReactNode }) {
  const pathname = usePathname();
  const atRoot   = pathname === '/configuracion';
  const current  = sections.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`)) ?? sections[0];
  // Con una sola sección el menú sobra
  const hasMenu  = sections.length > 1;
  const pane     = useRef<HTMLDivElement>(null);

  // La zona derecha es la misma entre secciones: cada una empieza desde arriba
  useEffect(() => { pane.current?.scrollTo(0, 0); }, [pathname]);

  return (
    // Se sale del relleno del panel (clinic-shell.tsx). En escritorio mide lo que la ventana y cada zona se desplaza por dentro
    <div className={cn('-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120',
      hasMenu && 'xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]')}>
      {hasMenu && (
        <nav aria-label="Secciones de la configuración" className={cn('flex min-h-0 min-w-0 flex-col', !atRoot && 'max-xl:hidden')}>
          {/* El título de la página es el de la sección; solo con el menú a la vista lo es este */}
          <p className={cn(TITLE, atRoot && 'max-xl:hidden')}>Configuración</p>
          {atRoot && <h1 className={cn(TITLE, 'xl:hidden')}>Configuración</h1>}
          <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 pb-4">
            {sections.map((section) => {
              const active = section === current;
              return (
                <li key={section.href}>
                  <Link href={section.href} aria-current={active && !atRoot ? 'page' : undefined}
                    className={cn('flex min-h-9.5 items-center justify-between gap-3 rounded-xl px-2.5 font-medium transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-coarse:min-h-11',
                      active && (atRoot ? 'xl:bg-secondary' : 'bg-secondary hover:bg-secondary'))}>
                    {section.label}
                    {section.count && <Suspense><Count value={section.count} /></Suspense>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <div ref={pane} className={cn('relative min-h-0 min-w-0 xl:overflow-y-auto', hasMenu && 'xl:border-l', hasMenu && atRoot && 'max-xl:hidden')}>
        <div className="mx-auto flex w-full max-w-170 flex-col gap-5.5 has-[[data-wide]]:max-w-220 px-4 pt-5 pb-10 sm:px-6 md:pt-8 md:pb-12">
          {hasMenu && pathname === current.href && (
            <Button asChild variant="ghost" size="sm" className="-mb-2 -ml-2.5 self-start text-foreground xl:hidden">
              <Link href="/configuracion"><ChevronLeftIcon />Configuración</Link>
            </Button>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

function Count({ value }: { value: Promise<number | null> }) {
  const count = use(value);
  return count !== null && <span className="text-xs font-normal text-muted-foreground tabular-nums">{count}</span>;
}
