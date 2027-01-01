'use client';

import { SearchIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PersonAvatar } from '@/components/person-avatar';
import { cn, searchText } from '@/lib/utils';

export interface StudyRow {
  id:       string;
  name:     string;
  initials: string;
  issuedAt: string;
  /** Cuánto lleva esperando: `35 días` */
  waiting:  string;
  /** Los estudios que faltan */
  missing:  string;
}

interface Props {
  /** La más antigua primero */
  orders:   StudyRow[];
  /** Cuántas trae la lista como máximo */
  limit:    number;
  /** La orden elegida */
  children: ReactNode;
}

/** Estudios pendientes: la lista a la izquierda y la orden a la derecha; en pantallas angostas se ve una u otra. */
export function StudiesPanel({ orders, limit, children }: Props) {
  const selected = useParams<{ id?: string }>().id;
  const [query, setQuery] = useState('');
  const pane = useRef<HTMLDivElement>(null);

  // La orden abierta sigue en la lista aunque ya no espere nada
  const current = orders.find(({ id }) => id === selected);
  const [last, setLast] = useState(current);
  if (current && current !== last) setLast(current);
  const settled = !current && last?.id === selected ? last : undefined;
  const listed  = settled ? [...orders, { ...settled, missing: 'Ya no espera resultados' }].sort((a, b) => a.issuedAt.localeCompare(b.issuedAt)) : orders;

  const wanted = searchText(query.trim());
  const rows   = listed.filter(({ id, name, missing }) => id === settled?.id || searchText(`${name} ${missing}`).includes(wanted));

  // Al llegar desde otra pantalla, la orden abierta queda a la vista
  useEffect(() => {
    const box = pane.current, row = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && row && row.offsetTop + row.offsetHeight > box.clientHeight) box.scrollTop = row.offsetTop - box.clientHeight / 3;
  }, []);

  return (
    // Se sale del relleno del panel (clinic-shell.tsx). En escritorio mide lo que la ventana y cada zona se desplaza por dentro
    <div className="-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section aria-label="Lista de órdenes" className={cn('flex min-h-0 min-w-0 flex-col', selected && 'max-xl:hidden')}>
        <header className="flex flex-col gap-3.5 px-4 pt-4.5 pb-3.5 sm:px-5">
          <div>
            <h1 className="text-lg font-semibold tracking-[-0.01em]">Estudios pendientes</h1>
            <p className="text-xs text-muted-foreground">Lo que pediste y aún no tiene resultado, lo más antiguo primero.</p>
          </div>
          {listed.length > 0 && (
            <label className="flex h-9 items-center gap-2 rounded-lg bg-muted px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring pointer-coarse:h-11">
              <SearchIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Filtrar por paciente o estudio" placeholder="Paciente o estudio" autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-[16px] text-foreground outline-none placeholder:text-muted-foreground md:text-sm [&::-webkit-search-cancel-button]:hidden" />
            </label>
          )}
        </header>
        <div ref={pane} className="relative min-h-0 flex-1 overflow-y-auto px-2.5 pb-4">
          {rows.length === 0 ? <p className="px-2.5 py-3 text-muted-foreground">{listed.length === 0 ? 'No esperas ningún resultado.' : 'Ninguna orden coincide.'}</p> : (
            <ul className="flex flex-col gap-0.5">
              {rows.map(({ id, name, initials, waiting, missing }) => (
                <li key={id}>
                  <Link href={`/estudios/${id}`} prefetch={false} aria-current={id === selected ? 'page' : undefined}
                    className="group flex items-start gap-3 rounded-xl px-2.5 py-2.5 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-secondary">
                    <PersonAvatar initials={initials} className="size-8 text-xs group-hover:bg-card group-aria-[current]:bg-card" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="line-clamp-2 min-w-0 font-medium wrap-anywhere">{name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums"><span className="sr-only">Espera: </span>{waiting}</span>
                      </span>
                      <span className="line-clamp-3 text-xs wrap-anywhere text-muted-foreground">{missing}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {orders.length >= limit && <p className="px-2.5 pt-4 text-xs text-muted-foreground">Se muestran las {limit} más antiguas. Las demás están en la ficha de cada paciente.</p>}
        </div>
      </section>

      <div className={cn('relative min-h-0 min-w-0 xl:overflow-y-auto xl:border-l', !selected && 'max-xl:hidden')}>
        {selected ? children : orders.length > 0 && <p className="flex h-full items-center justify-center p-8 text-center text-muted-foreground">Elige una orden para ver qué falta y agregar sus resultados.</p>}
      </div>
    </div>
  );
}
