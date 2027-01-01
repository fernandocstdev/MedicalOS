import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  identity: ReactNode;
  actions?: ReactNode;
  /** Lo que se consulta mientras se trabaja */
  aside:    ReactNode;
  asideLabel: string;
  /** En pantallas angostas el contexto va justo después del paciente: quien no lee la nota viene a los signos vitales */
  asideFirst?: boolean;
  children: ReactNode;
}

/**
 * Una consulta o una cita, de borde a borde del panel (clinic-shell.tsx): el trabajo a la izquierda y su contexto a la derecha.
 * En escritorio cada zona se desplaza por dentro, para tener las alergias a la vista mientras se escribe. Las zonas llevan
 * `relative`: sin él, lo absoluto de adentro (los `sr-only` de las opciones) se sale del desplazamiento y alarga la página.
 */
export function ContextLayout({ identity, actions, aside, asideLabel, asideFirst, children }: Props) {
  return (
    <article className="-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
      <div className={cn('relative flex min-w-0 flex-col px-4 pb-10 sm:px-6 md:px-8 xl:overflow-y-auto xl:border-r', asideFirst && 'max-xl:contents')}>
        {/* En el celular solo se quedan fijos los botones: con el nombre ocuparían media pantalla */}
        <header className={cn('z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 bg-panel max-md:contents md:sticky md:top-0 md:-mx-8 md:px-8 md:pt-7 md:pb-5', asideFirst && 'md:max-xl:mx-0')}>
          <div className={cn('min-w-0 max-md:pt-5', asideFirst && 'max-md:px-4 sm:max-md:px-6')}>{identity}</div>
          {actions && <div className={cn('flex flex-wrap items-center gap-2 max-md:sticky max-md:top-0 max-md:z-10 max-md:bg-panel max-md:px-4 max-md:py-3 sm:max-md:px-6', !asideFirst && 'max-md:-mx-4 sm:max-md:-mx-6')}>{actions}</div>}
        </header>
        <div className={cn('flex flex-col gap-8', asideFirst && 'max-xl:order-2 max-xl:px-4 max-xl:py-7 sm:max-xl:px-6 md:max-xl:px-8')}>{children}</div>
      </div>
      <aside aria-label={asideLabel} className={cn('relative flex min-w-0 flex-col gap-6 border-t px-4 py-7 sm:px-6 md:max-xl:px-8 xl:overflow-y-auto xl:border-t-0',
        asideFirst && 'max-xl:order-1 max-xl:border-b')}>
        {aside}
      </aside>
    </article>
  );
}
