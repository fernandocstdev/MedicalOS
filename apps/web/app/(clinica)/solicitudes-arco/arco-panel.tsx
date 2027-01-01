'use client';

import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { ARCO_REQUEST_TYPE_LABELS } from '@medicalos/types';
import { ArcoStatusChip, DeadlineChip } from '@/components/arco-status';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { deadlineOf, type ArcoRequest } from '@/lib/arco';
import { cn } from '@/lib/utils';

type Row = Pick<ArcoRequest, 'id' | 'type' | 'status' | 'dueOn' | 'resolvedAt'> & { name: string };

const FILTERS = [
  { value: 'pendientes', label: 'Pendientes', empty: 'No hay solicitudes pendientes.' },
  { value: 'resueltas',  label: 'Resueltas',  empty: 'Aún no se ha resuelto ninguna solicitud.' },
  { value: 'todas',      label: 'Todas',      empty: 'Aún no se ha registrado ninguna solicitud.' },
] as const;

interface Props {
  /** Pendientes primero, la que vence antes arriba */
  requests: Row[];
  today:    string;
  /** La solicitud elegida */
  children: ReactNode;
}

/** Solicitudes ARCO: la lista a la izquierda y la solicitud a la derecha; en pantallas angostas se ve una u otra. */
export function ArcoPanel({ requests, today, children }: Props) {
  const selected = useParams<{ id?: string }>().id;
  const estado   = useSearchParams().get('estado');
  const filter   = FILTERS.find(({ value }) => value === estado) ?? FILTERS[0];
  const query    = filter === FILTERS[0] ? '' : `?estado=${filter.value}`;
  const pane     = useRef<HTMLDivElement>(null);

  const resolved = requests.filter(({ status }) => status !== 'PENDING').sort((a, b) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? ''));
  const pending  = requests.filter(({ status }) => status === 'PENDING');
  // La solicitud abierta sigue en la lista aunque se acabe de responder
  const rows = filter.value === 'todas' ? [...pending, ...resolved] : filter.value === 'resueltas' ? resolved
    : [...pending, ...resolved.filter(({ id }) => id === selected)];

  // Al llegar desde otra pantalla, la solicitud abierta queda a la vista
  useEffect(() => {
    const box = pane.current, row = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && row && row.offsetTop + row.offsetHeight > box.clientHeight) box.scrollTop = row.offsetTop - box.clientHeight / 3;
  }, []);

  return (
    // Se sale del relleno del panel (clinic-shell.tsx). En escritorio mide lo que la ventana y cada zona se desplaza por dentro
    <div className="-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <section aria-label="Lista de solicitudes" className={cn('flex min-h-0 min-w-0 flex-col', selected && 'max-xl:hidden')}>
        <header className="flex flex-col gap-3.5 px-4 pt-4.5 pb-3.5 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-lg font-semibold tracking-[-0.01em]">Solicitudes ARCO</h1>
            <Button asChild variant="outline" size="icon"><Link href="/solicitudes-arco/nueva" aria-label="Registrar solicitud" title="Registrar solicitud"><PlusIcon strokeWidth={1.75} /></Link></Button>
          </div>
          <div role="group" aria-label="Filtrar solicitudes" className={SEGMENTED}>
            {FILTERS.map(({ value, label }) => (
              // Cambia la lista sin navegar: la solicitud abierta no se vuelve a leer
              <button key={value} type="button" aria-pressed={value === filter.value} className={SEGMENT}
                onClick={() => window.history.replaceState(null, '', `${window.location.pathname}${value === 'pendientes' ? '' : `?estado=${value}`}`)}>{label}</button>
            ))}
          </div>
        </header>
        <div ref={pane} className="relative min-h-0 flex-1 overflow-y-auto px-2.5 pb-4">
          {rows.length === 0 ? (
            <div className="flex flex-col items-start gap-3 px-2.5 py-3">
              <p className="text-muted-foreground">{requests.length === 0 ? 'Aún no se ha registrado ninguna solicitud. La ley da 20 días hábiles para responder cada una.' : filter.empty}</p>
              {requests.length === 0 && <Button asChild variant="outline"><Link href="/solicitudes-arco/nueva">Registrar la primera</Link></Button>}
            </div>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {rows.map(({ id, name, type, status, dueOn }) => (
                <li key={id}>
                  <Link href={`/solicitudes-arco/${id}${query}`} aria-current={id === selected ? 'page' : undefined}
                    className="flex items-start gap-3 rounded-xl px-2.5 py-2 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-secondary">
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-medium wrap-anywhere">{name}</span>
                      <span className="block text-xs text-muted-foreground">{ARCO_REQUEST_TYPE_LABELS[type]}</span>
                    </span>
                    {status === 'PENDING' && deadlineOf(dueOn, today).tone === 'overdue' ? <DeadlineChip dueOn={dueOn} today={today} /> : <ArcoStatusChip status={status} />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className={cn('relative min-h-0 min-w-0 xl:overflow-y-auto xl:border-l', !selected && 'max-xl:hidden')}>
        {selected ? children : requests.length > 0 && <p className="flex h-full items-center justify-center p-8 text-center text-muted-foreground">Elige una solicitud para ver qué pide y responderla.</p>}
      </div>
    </div>
  );
}
