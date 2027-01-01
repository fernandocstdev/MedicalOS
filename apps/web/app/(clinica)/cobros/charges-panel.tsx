'use client';

import type { ChargeStatus } from '@medicalos/types';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { ChargeStatusChip } from '@/components/charge-status';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { cn } from '@/lib/utils';
import { BillingHeader } from './billing-header';

export interface ChargeRow { id: string; name: string; concept: string; createdAt: string; date: string; total: string; balance: string; status: ChargeStatus }

interface Props {
  pending:     ChargeRow[];
  all:         ChargeRow[];
  /** Cuántos trae cada lista como máximo */
  limit:       number;
  description: string;
  canCharge:   boolean;
  /** Presupuestos aceptados que aún no se cobran */
  quotes?:     ReactNode;
  /** La cuenta elegida */
  children:    ReactNode;
}

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-2.5 sm:grid-cols-[minmax(0,1fr)_5rem_6rem_6rem_7.5rem]';

/** Cobros: la lista a la izquierda y la cuenta a la derecha; en pantallas angostas se ve una u otra. */
export function ChargesPanel({ pending, all, limit, description, canCharge, quotes, children }: Props) {
  const selected = useParams<{ id?: string }>().id;
  const showAll  = useSearchParams().get('ver') === 'todos';
  const pane     = useRef<HTMLDivElement>(null);

  // El cobro abierto sigue en la lista aunque se acabe de pagar
  const open = !showAll && !pending.some(({ id }) => id === selected) ? all.find(({ id }) => id === selected) : undefined;
  const rows = showAll ? all : open ? [...pending, open].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : pending;

  // Cambia la lista sin navegar: la cuenta abierta no se vuelve a leer
  const show = (every: boolean) => window.history.replaceState(null, '', `${window.location.pathname}${every ? '?ver=todos' : ''}`);

  // Al llegar desde otra pantalla, el cobro abierto queda a la vista
  useEffect(() => {
    const box = pane.current, row = box?.querySelector<HTMLElement>('[aria-current=true]');
    if (box && row && row.offsetTop + row.offsetHeight > box.clientHeight) box.scrollTop = row.offsetTop - box.clientHeight / 3;
  }, []);

  return (
    // Se sale del relleno del panel (clinic-shell.tsx). En escritorio mide lo que la ventana y cada zona se desplaza por dentro
    <div className="-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
      <div ref={pane} className={cn('relative flex min-h-0 min-w-0 flex-col gap-6 px-4 pt-5 pb-8 sm:px-6 md:px-8 md:pt-7 xl:overflow-y-auto', selected && 'max-xl:hidden')}>
        <BillingHeader section="charges" description={description} canCharge={canCharge} />
        <div className="flex min-w-0 flex-col gap-3">
          <div role="group" aria-label="Filtrar cobros" className={SEGMENTED}>
            <button type="button" aria-pressed={!showAll} onClick={() => show(false)} className={SEGMENT}>Por cobrar</button>
            <button type="button" aria-pressed={showAll} onClick={() => show(true)} className={SEGMENT}>Todos</button>
          </div>
          {!showAll && quotes}
          {rows.length === 0 ? <p className="py-3">{showAll ? 'Aún no hay cobros.' : 'Todo está cobrado.'}</p> : (
            <div className="-mx-2.5">
              <div aria-hidden className={cn(COLUMNS, 'h-8 border-b text-xs text-muted-foreground')}>
                <span>Paciente</span>
                <span className="hidden sm:block">Fecha</span>
                <span className="hidden text-right sm:block">Total</span>
                <span className="text-right">Debe</span>
                <span className="hidden sm:block">Estado</span>
              </div>
              <ul>
                {rows.map((row) => (
                  <li key={row.id} className="mt-0.5">
                    <Link href={`/cobros/${row.id}${showAll ? '?ver=todos' : ''}`} aria-current={row.id === selected ? 'true' : undefined}
                      className={cn(COLUMNS, 'min-h-13.5 gap-y-1 rounded-lg py-2 tabular-nums transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-secondary')}>
                      <span className="min-w-0 max-sm:row-span-2">
                        <span className="line-clamp-2 font-medium wrap-anywhere">{row.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{row.concept}</span>
                      </span>
                      <span className="hidden whitespace-nowrap text-muted-foreground sm:block">{row.date}</span>
                      <span className="hidden text-right text-muted-foreground sm:block"><span className="sr-only">Total </span>{row.total}</span>
                      <span className="text-right font-medium"><span className="sr-only">Debe </span>{row.balance}</span>
                      <span className="max-sm:text-right"><ChargeStatusChip status={row.status} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
              {(showAll ? all : pending).length >= limit && (
                <p className="px-2.5 pt-4 text-xs text-muted-foreground">
                  Se muestran los {limit} {showAll ? 'más recientes' : 'más antiguos'}. Los demás están en la ficha de cada paciente.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className={cn('relative min-h-0 min-w-0 xl:overflow-y-auto xl:border-l', !selected && 'max-xl:hidden')}>
        {selected ? children : all.length > 0 && <p className="flex h-full items-center justify-center p-8 text-center text-muted-foreground">Elige un cobro para ver su cuenta.</p>}
      </div>
    </div>
  );
}
