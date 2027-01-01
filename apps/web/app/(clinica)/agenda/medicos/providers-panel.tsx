'use client';

import { ChevronLeftIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import type { ProviderStatusName } from '@medicalos/types';
import { PersonAvatar } from '@/components/person-avatar';
import { ProviderStatusChip } from '@/components/provider-status';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const ROOT = '/agenda/medicos';

interface Props {
  providers: { id: string; name: string; initials: string; specialty: string; status: ProviderStatusName }[];
  /** Puede agregar médicos */
  canAdd:    boolean;
  /** El médico elegido, o el alta */
  children:  ReactNode;
}

/**
 * Médicos: la lista a la izquierda y el elegido a la derecha; en pantallas angostas se ve una u otro.
 * `/agenda/medicos` abre el primero en escritorio y solo la lista en pantallas angostas.
 */
export function ProvidersPanel({ providers, canAdd, children }: Props) {
  const pathname = usePathname();
  const atRoot   = pathname === ROOT;
  const pane     = useRef<HTMLDivElement>(null);

  // La zona derecha es la misma entre médicos: cada uno empieza desde arriba
  useEffect(() => { pane.current?.scrollTo(0, 0); }, [pathname]);

  return (
    // Se sale del relleno del panel (clinic-shell.tsx). En escritorio mide lo que la ventana y cada zona se desplaza por dentro
    <div className="-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <section aria-label="Lista de médicos" className={cn('flex min-h-0 min-w-0 flex-col', !atRoot && 'max-xl:hidden')}>
        <header className="flex flex-col gap-1.5 px-4 pt-3.5 pb-3.5 sm:px-5">
          <Button asChild variant="ghost" size="sm" className="-ml-2.5 self-start text-muted-foreground"><Link href="/agenda"><ChevronLeftIcon />Agenda</Link></Button>
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h1 className="text-lg font-semibold tracking-[-0.01em]">Médicos</h1>
            {canAdd && <Button asChild variant="outline" size="icon"><Link href={`${ROOT}/nuevo`} aria-label="Agregar médico" title="Agregar médico"><PlusIcon strokeWidth={1.75} /></Link></Button>}
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-4">
          {providers.length === 0 ? (
            <div className="flex flex-col items-start gap-3 px-2.5 py-3">
              <p className="text-muted-foreground">Aún no hay médicos registrados.</p>
              {canAdd && <Button asChild variant="outline"><Link href={`${ROOT}/nuevo`}>Agregar el primero</Link></Button>}
            </div>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {providers.map(({ id, name, initials, specialty, status }, index) => (
                <li key={id}>
                  <Link href={`${ROOT}/${id}`} aria-current={pathname === `${ROOT}/${id}` ? 'page' : undefined}
                    className={cn('flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-secondary',
                      atRoot && index === 0 && 'xl:bg-secondary')}>
                    <PersonAvatar initials={initials} className="size-9 bg-secondary text-sm" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-medium wrap-anywhere">{name}</span>
                      <span className="line-clamp-2 text-xs text-muted-foreground wrap-anywhere">{specialty}</span>
                    </span>
                    <ProviderStatusChip status={status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div ref={pane} className={cn('relative min-h-0 min-w-0 xl:overflow-y-auto xl:border-l', atRoot && 'max-xl:hidden')}>
        <div className="mx-auto flex w-full max-w-170 flex-col gap-7.5 px-4 pt-5 pb-10 sm:px-6 md:pt-8 md:pb-12">
          <Button asChild variant="ghost" size="sm" className="-mb-4 -ml-2.5 self-start text-foreground xl:hidden">
            <Link href={ROOT}><ChevronLeftIcon />Médicos</Link>
          </Button>
          {children}
        </div>
      </div>
    </div>
  );
}
