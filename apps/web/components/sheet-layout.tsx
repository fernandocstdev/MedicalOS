import { BanIcon, ChevronLeftIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PrintButton } from '@/components/print-button';
import { Section } from '@/components/section';
import { StatusChip } from '@/components/status-chip';
import { cn } from '@/lib/utils';

/** Dos columnas iguales de borde a borde del panel (clinic-shell.tsx); al imprimir queda solo la hoja. */
export const SHEET_GRID = '-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120 xl:grid-cols-2 print:m-0 print:block print:h-auto print:min-h-0 print:overflow-visible print:rounded-none';
/** La columna izquierda: lo que se hace con la hoja */
export const SHEET_SIDE = 'relative flex min-w-0 flex-col px-4 py-5 sm:px-6 md:px-8 md:py-7 xl:overflow-y-auto print:hidden';
/** La columna derecha: la hoja */
export const SHEET_VIEW = 'relative min-w-0 border-t px-4 py-7 sm:px-6 xl:overflow-y-auto xl:border-t-0 xl:border-l print:overflow-visible print:border-0 print:p-0';

/** La hoja sobre gris, un poco reducida; al imprimir, a su tamaño y sin fondo. */
export function PaperStage({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl bg-background p-3 sm:p-6 print:bg-transparent print:p-0">
      <div className="mx-auto max-w-[36rem] shadow-panel [zoom:0.85] print:max-w-none print:shadow-none print:[zoom:1]">{children}</div>
    </div>
  );
}

interface Props {
  back:       { href: string; label: string };
  title:      string;
  /** Debajo del título: el folio o la fecha */
  reference:  string;
  status?:    ReactNode;
  /** Junto a Imprimir */
  actions?:   ReactNode;
  /** Por qué se canceló, y cuándo y quién */
  cancelled?: { reason: string | null; detail: string } | null;
  /** Lo que se hace con este documento */
  children?:  ReactNode;
  /** Recuadro de datos */
  facts:      ReactNode;
  paper:      ReactNode;
}

/** Algo que se imprime: a la izquierda qué es y qué se hace con ello; a la derecha, la hoja como sale en papel. */
export function SheetLayout({ back, title, reference, status, actions, cancelled, children, facts, paper }: Props) {
  return (
    <div className={SHEET_GRID}>
      <div className={cn(SHEET_SIDE, 'gap-5.5')}>
        <header className="flex flex-col gap-2">
          <Link href={back.href} prefetch={false} className="-ml-1 flex max-w-full items-center gap-1 self-start rounded-sm py-1 text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
            <ChevronLeftIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} /><span className="min-w-0 truncate">{back.label}</span>
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2.5">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
              <p className="text-muted-foreground tabular-nums">{reference}</p>
            </div>
            {cancelled ? <StatusChip icon={BanIcon} tone="neutral">Cancelado</StatusChip> : status}
          </div>
        </header>
        <div className="flex flex-wrap gap-2"><PrintButton />{actions}</div>
        {cancelled && (
          <div role="status" className="rounded-xl bg-destructive-soft px-4 py-3 text-destructive">
            <p className="font-semibold">Cancelado, sin validez</p>
            {cancelled.reason && <p className="wrap-anywhere">{cancelled.reason}</p>}
            <p className="mt-0.5 text-xs tabular-nums">{cancelled.detail}</p>
          </div>
        )}
        {children}
        <Section title="Datos">{facts}</Section>
      </div>
      <div className={SHEET_VIEW}><PaperStage>{paper}</PaperStage></div>
    </div>
  );
}
