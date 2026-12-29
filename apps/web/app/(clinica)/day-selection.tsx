'use client';

import { TriangleAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { createContext, useContext, useState, useTransition, type ReactNode } from 'react';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { PersonAvatar } from '@/components/person-avatar';
import { Button } from '@/components/ui/button';
import type { AppointmentStatus } from '@/lib/agenda';
import { cn } from '@/lib/utils';
import { OpenEncounterButton } from './consultas/open-button';
import { loadBackground, type PatientBackground } from './home-actions';

/** Una cita del inicio, ya con sus textos. */
export interface DayItem {
  id:        string;
  patientId: string;
  name:      string;
  initials:  string;
  phone:     string;
  /** `09:30` */
  time:      string;
  /** `Hoy, 09:30` */
  when:      string;
  reason:    string | null;
  provider:  string;
  status:    AppointmentStatus;
  /** Texto del botón con que quien mira abre la consulta; `null` si no le toca */
  action:    string | null;
}

const Selection = createContext<{ selected?: DayItem; isNext: boolean; select: (id: string) => void }>({ isNext: true, select: () => {} });

/** Qué cita se ve en el panel: la siguiente, hasta que se elige otra de la lista. */
export function DaySelection({ items, next, children }: { items: DayItem[]; next?: DayItem; children: ReactNode }) {
  const [chosen, select] = useState<string>();
  // La elegida puede salir de la lista al actualizarse el inicio
  const selected = items.find(({ id }) => id === chosen) ?? next;
  return <Selection value={{ selected, isNext: selected?.id === next?.id, select }}>{children}</Selection>;
}

/** Renglón de una cita. Con el panel al lado la muestra ahí; en pantallas angostas abre la cita. */
export function DayRow({ item, showProvider }: { item: DayItem; showProvider: boolean }) {
  const { selected, select } = useContext(Selection);
  return (
    <Link href={`/agenda/citas/${item.id}`} aria-current={selected?.id === item.id || undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || !window.matchMedia('(min-width: 80rem)').matches) return;
        event.preventDefault();
        select(item.id);
      }}
      className={cn('-mx-2.5 flex min-h-10 items-center gap-3 rounded-lg px-2.5 py-1.5 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11', selected?.id === item.id && 'xl:bg-secondary')}>
      <span className="w-10 shrink-0 text-muted-foreground tabular-nums">{item.time}</span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-medium wrap-anywhere">{item.name}</span>
        {showProvider && <span className="line-clamp-1 text-xs text-muted-foreground">{item.provider}</span>}
      </span>
      <AppointmentStatusChip status={item.status} />
    </Link>
  );
}

/** Dato corto, a la derecha de su nombre; si no cabe, pasa abajo y se lee desde la izquierda. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="max-w-full min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}

/** A quién toca y qué hacer: hora, motivo y, si el rol puede verlos, sus antecedentes. */
export function NextPatient({ seesBackground }: { seesBackground: boolean }) {
  const { selected: item, isNext } = useContext(Selection);
  const [background, setBackground] = useState<{ patientId: string; data: PatientBackground | null }>();
  const [loading, startLoading] = useTransition();
  if (!item) return (
    <section aria-label="Siguiente paciente">
      <h2 className="font-semibold">Siguiente paciente</h2>
      <p className="mt-1 text-muted-foreground">No hay citas por atender en los próximos días.</p>
    </section>
  );
  const known = background?.patientId === item.patientId ? background.data : undefined;

  return (
    <section aria-label="Paciente" aria-live="polite" className="flex flex-col gap-3.5">
      <p className="text-xs text-muted-foreground">{isNext ? 'Siguiente paciente' : 'Paciente elegido'}</p>
      <div className="flex items-center gap-3">
        <PersonAvatar initials={item.initials} className="size-10 bg-secondary" />
        <div className="min-w-0">
          <h2 className="text-base leading-snug font-semibold tracking-[-0.01em] wrap-anywhere">{item.name}</h2>
          <p className="text-xs text-muted-foreground tabular-nums">{item.when}</p>
        </div>
      </div>
      <dl className="divide-y rounded-xl bg-muted px-3 py-1">
        <Fact label="Estado"><AppointmentStatusChip status={item.status} /></Fact>
        {item.reason && <Fact label="Motivo"><span className="line-clamp-3">{item.reason}</span></Fact>}
        <Fact label="Médico">{item.provider}</Fact>
        <Fact label="Teléfono"><a href={`tel:${item.phone.replace(/\s/g, '')}`} className="rounded-sm tabular-nums hover:underline">{item.phone}</a></Fact>
        {known && (
          <>
            <Fact label="Edad">{known.age}</Fact>
            <Fact label="Alergias">
              {known.allergies.length > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-2xl bg-primary px-2.5 py-0.5 text-left text-xs font-medium text-primary-foreground">
                  <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />{known.allergies.join(', ')}
                </span>
              ) : known.noAllergies}
            </Fact>
            <Fact label="Enfermedades">{known.conditions}</Fact>
            <Fact label="Medicamentos">{known.medications}</Fact>
          </>
        )}
        {seesBackground && !known && (
          <div className="py-1">
            <button type="button" disabled={loading} onClick={() => startLoading(async () => setBackground({ patientId: item.patientId, data: await loadBackground(item.patientId) }))}
              className="flex min-h-8 w-full items-center gap-1.5 rounded-md text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 pointer-coarse:min-h-11">
              <TriangleAlertIcon aria-hidden className="size-3.5" strokeWidth={1.75} />{loading ? 'Cargando…' : 'Ver alergias y antecedentes'}
            </button>
            {known === null && !loading && <p role="alert" className="pb-1.5 text-xs text-destructive">No se pudieron cargar. Intenta de nuevo.</p>}
          </div>
        )}
      </dl>
      <div className="flex flex-wrap gap-2 *:flex-1">
        <Button asChild variant="outline"><Link href={`/pacientes/${item.patientId}`}>Ver ficha</Link></Button>
        {item.action
          ? <OpenEncounterButton key={item.id} target={{ appointmentId: item.id }} label={item.action} />
          : <Button asChild><Link href={`/agenda/citas/${item.id}`}>Ver cita</Link></Button>}
      </div>
    </section>
  );
}
