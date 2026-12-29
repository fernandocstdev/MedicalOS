'use client';

import { CalendarClockIcon, FileTextIcon, TriangleAlertIcon, UserIcon } from 'lucide-react';
import Link from 'next/link';
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ComponentProps, type ReactNode } from 'react';
import type { UserRoleName } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { PersonAvatar } from '@/components/person-avatar';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { appointmentMinutes, canEditAppointment, capitalize, doctorName, encounterAction, formatDay, formatTime, initials, localDateOf, todayIn, type Appointment } from '@/lib/agenda';
import { placeLabel, type Branch } from '@/lib/branches';
import { formatPhone } from '@/lib/patients';
import { formatDuration, formatPrice } from '@/lib/services';
import { cn } from '@/lib/utils';
import { OpenEncounterButton } from '../consultas/open-button';
import { loadHistory, type PatientHistory } from './actions';
import { ACTION_ITEM, StatusActions } from './citas/[id]/status-actions';

interface AgendaInfo {
  timeZone: string;
  /** Momento en que se cargó la agenda */
  now:      string;
  user:     { role: UserRoleName; providerId: string | null };
  /** Puede leer alergias, antecedentes y consultas */
  seesHistory: boolean;
  /** Sucursales, si la clínica usa varias o tiene consultorios */
  branches: Branch[] | null;
}
interface AgendaState extends AgendaInfo {
  selected?: Appointment;
  select:    (id: string, link: HTMLElement) => void;
}
const Agenda = createContext<AgendaState | null>(null);

/** Desde este ancho el detalle va en su columna; en pantallas más angostas se abre encima. */
const WIDE = '(min-width: 80rem)';

interface ProviderProps {
  value:        AgendaInfo;
  appointments: Appointment[];
  /** La que se muestra hasta que se elige otra */
  initial?:     string;
  children:     ReactNode;
}

/** Qué cita se ve en el detalle. */
export function AgendaProvider({ value, appointments, initial, children }: ProviderProps) {
  const [chosen, setChosen] = useState<string>();
  const [open, setOpen] = useState(false);
  const link = useRef<HTMLElement>(null);
  // La elegida puede no estar en el periodo al que se cambió
  const selected = appointments.find(({ id }) => id === chosen) ?? appointments.find(({ id }) => id === initial);
  const select = (id: string, element: HTMLElement) => {
    link.current = element;
    setChosen(id);
    if (!window.matchMedia(WIDE).matches) setOpen(true);
  };
  return (
    <Agenda value={{ ...value, selected, select }}>
      {children}
      <Sheet open={open && Boolean(selected)} onOpenChange={setOpen}>
        {/* Al cerrar, el foco vuelve a la cita: no hay un Trigger de Radix que lo haga */}
        <SheetContent onCloseAutoFocus={(event) => { event.preventDefault(); link.current?.focus(); }}>
          {selected && (
            <div className="min-h-0 overflow-y-auto p-6">
              <SheetTitle className="sr-only">{selected.patient.firstName} {selected.patient.lastName}</SheetTitle>
              <SheetDescription className="sr-only">Detalle de la cita</SheetDescription>
              <AppointmentSummary key={selected.id} appointment={selected} className="[&>header]:pr-10" />
            </div>
          )}
        </SheetContent>
      </Sheet>
    </Agenda>
  );
}

/** Cita de la agenda: el clic muestra su detalle sin salir de la vista; en otra pestaña, su página completa. */
export function AppointmentLink({ appointment, ...props }: { appointment: Appointment } & Omit<ComponentProps<typeof Link>, 'href'>) {
  const { selected, select } = useContext(Agenda)!;
  const isSelected = selected?.id === appointment.id;
  return (
    <Link {...props} href={`/agenda/citas/${appointment.id}`} aria-current={isSelected || undefined} data-selected={isSelected || undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        select(appointment.id, event.currentTarget);
      }} />
  );
}

/** Lista del día. Al abrir, la cita elegida queda a la vista. */
export function DayScroll({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = box.current?.querySelector<HTMLElement>('[aria-current]');
    if (box.current && row && row.offsetTop + row.offsetHeight > box.current.clientHeight) box.current.scrollTop = row.offsetTop - box.current.clientHeight / 3;
  }, []);
  return <div ref={box} className="relative min-h-0 flex-1 overflow-y-auto px-2.5 pt-2.5 pb-5">{children}</div>;
}

/** Columna derecha: en el día, la ficha para atender; en las demás vistas, el resumen de la cita. */
export function AppointmentAside({ full }: { full: boolean }) {
  const { selected } = useContext(Agenda)!;
  return (
    <aside aria-label="Cita elegida" aria-live="polite" className={cn('hidden min-w-0 overflow-y-auto border-l xl:block', full ? 'px-7.5 pt-7 pb-10' : 'px-5 py-5.5')}>
      {!selected
        ? <p className="text-muted-foreground">Elige una cita para ver su detalle.</p>
        : full ? <AppointmentFull key={selected.id} appointment={selected} /> : <AppointmentSummary key={selected.id} appointment={selected} />}
    </aside>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="max-w-full min-w-0 wrap-anywhere tabular-nums">{children}</dd>
    </div>
  );
}
const FACTS = 'divide-y rounded-xl bg-muted px-4';

/** Los datos de la cita que no se dicen en otra parte del detalle. */
function AppointmentFacts({ appointment, showDay }: { appointment: Appointment; showDay?: boolean }) {
  const { timeZone, branches } = useContext(Agenda)!;
  const { startsAt, endsAt, arrivedAt, provider, branch, room, service, patient, cancellationReason } = appointment;
  return (
    <>
      {showDay && <Fact label="Día">{capitalize(formatDay(localDateOf(startsAt, timeZone)))}</Fact>}
      <Fact label="Hora">{formatTime(startsAt, timeZone)} a {formatTime(endsAt, timeZone)}<span className="text-muted-foreground"> · {formatDuration(appointmentMinutes(appointment))}</span></Fact>
      {arrivedAt && <Fact label="Llegó">{formatTime(arrivedAt, timeZone)}</Fact>}
      <Fact label="Médico">{doctorName(provider)}</Fact>
      {branches && <Fact label="Lugar">{placeLabel(branches, { branchId: branch.id, roomId: room?.id ?? null })}</Fact>}
      {service && <Fact label="Servicio">{service.name}<span className="text-muted-foreground"> · {formatPrice(service.price)}</span></Fact>}
      <Fact label="Teléfono"><a href={`tel:${patient.phone}`} className="rounded-sm hover:underline">{formatPhone(patient.phone)}</a></Fact>
      {cancellationReason && <Fact label="Se canceló por">{cancellationReason}</Fact>}
    </>
  );
}

/** Qué puede hacer con la cita quien la ve. */
function useActions(appointment: Appointment) {
  const { timeZone, now, user } = useContext(Agenda)!;
  const today = todayIn(timeZone, new Date(now));
  return {
    openLabel: encounterAction(appointment, user, today, timeZone),
    status: {
      id: appointment.id, status: appointment.status, started: now >= appointment.startsAt,
      today: localDateOf(appointment.startsAt, timeZone) === today, ownEncounter: user.providerId === appointment.provider.id,
    },
  };
}

/** Resumen de la cita: columna de la semana y el mes, y panel en pantallas angostas. */
function AppointmentSummary({ appointment, className }: { appointment: Appointment; className?: string }) {
  const { openLabel, status } = useActions(appointment);
  const { patient, reason } = appointment;
  return (
    <div className={cn('flex flex-col gap-5', className)}>
      <header className="flex flex-col items-start gap-1.5">
        <h2 className="text-lg font-semibold tracking-[-0.01em] wrap-anywhere">{patient.firstName} {patient.lastName}</h2>
        <AppointmentStatusChip status={appointment.status} />
      </header>
      <dl className={FACTS}>
        <Fact label="Motivo">{reason ?? <span className="text-muted-foreground">Sin registrar</span>}</Fact>
        <AppointmentFacts appointment={appointment} showDay />
      </dl>
      <div className="flex flex-col gap-2">
        {openLabel && <div className="[&_button]:w-full"><OpenEncounterButton target={{ appointmentId: appointment.id }} label={openLabel} /></div>}
        <StatusActions {...status}>
          {canEditAppointment(appointment) && <Button asChild variant="outline" className="order-first col-span-full mb-1"><Link href={`/agenda/citas/${appointment.id}/editar`}>Cambiar horario</Link></Button>}
          <Button asChild variant="ghost" className={ACTION_ITEM}><Link href={`/pacientes/${patient.id}`}><UserIcon />Ver ficha</Link></Button>
          <Button asChild variant="ghost" className={ACTION_ITEM}><Link href={`/agenda/citas/${appointment.id}`}><FileTextIcon />Cita completa</Link></Button>
        </StatusActions>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h3 className="mb-2 font-semibold">{title}</h3>{children}</section>;
}

/** La ficha para atender: quién es, a qué viene, qué hay que saber antes y sus consultas anteriores. */
function AppointmentFull({ appointment }: { appointment: Appointment }) {
  const { timeZone, seesHistory } = useContext(Agenda)!;
  const { openLabel, status } = useActions(appointment);
  const [history, setHistory] = useState<PatientHistory | null>();
  const [loading, startLoading] = useTransition();
  const { patient, reason } = appointment;

  return (
    <div className="flex flex-col gap-6.5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <PersonAvatar initials={initials(patient)} className="size-12 bg-secondary text-base" />
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-[-0.02em] wrap-anywhere">{patient.firstName} {patient.lastName}</h2>
            <p className="text-xs text-muted-foreground tabular-nums">{history ? history.age : formatPhone(patient.phone)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href={`/pacientes/${patient.id}`}>Ver ficha</Link></Button>
          {openLabel && <OpenEncounterButton target={{ appointmentId: appointment.id }} label={openLabel} />}
        </div>
      </header>

      <Section title="Motivo"><p className="wrap-anywhere tabular-nums">{reason ?? 'Sin motivo registrado'}, {formatTime(appointment.startsAt, timeZone)}</p></Section>

      {seesHistory && (
        <Section title="Antes de atender">
          {history ? (
            <dl className={FACTS}>
              <Fact label="Alergias">
                {history.allergies.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-2xl bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                    <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />{history.allergies.join(', ')}
                  </span>
                ) : history.noAllergies}
              </Fact>
              <Fact label="Medicamentos">{history.medications}</Fact>
              <Fact label="Enfermedades">{history.conditions}</Fact>
            </dl>
          ) : (
            <div className="rounded-xl bg-muted px-4 py-1.5">
              <button type="button" disabled={loading} onClick={() => startLoading(async () => setHistory(await loadHistory(patient.id, appointment.encounter?.id).catch(() => null)))}
                className="flex min-h-8 w-full items-center gap-1.5 rounded-md text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 pointer-coarse:min-h-11">
                <TriangleAlertIcon aria-hidden className="size-3.5" strokeWidth={1.75} />{loading ? 'Cargando…' : 'Ver alergias, antecedentes y consultas anteriores'}
              </button>
              {history === null && !loading && <p role="alert" className="pb-1.5 text-xs text-destructive">No se pudieron cargar. Intenta de nuevo.</p>}
            </div>
          )}
        </Section>
      )}

      {history?.encounters && (
        <Section title="Consultas anteriores">
          {history.encounters.length === 0 ? <p className="text-muted-foreground">Es su primera consulta.</p> : (
            <ul className="divide-y border-b">
              {history.encounters.map(({ id, title, date, text, href }) => (
                <li key={id} className="py-3">
                  <div className="flex items-baseline justify-between gap-4">
                    {href ? <Link href={href} className="rounded-sm font-medium wrap-anywhere outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{title}</Link> : <span className="font-medium">{title}</span>}
                    <span className="shrink-0 text-muted-foreground tabular-nums">{date}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-muted-foreground wrap-anywhere">{text}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <Section title="Cita">
        <dl className={cn(FACTS, 'mb-3')}><Fact label="Estado"><AppointmentStatusChip status={appointment.status} /></Fact><AppointmentFacts appointment={appointment} /></dl>
        <StatusActions {...status}>
          {canEditAppointment(appointment) && <Button asChild variant="ghost" className={ACTION_ITEM}><Link href={`/agenda/citas/${appointment.id}/editar`}><CalendarClockIcon />Cambiar horario</Link></Button>}
          <Button asChild variant="ghost" className={ACTION_ITEM}><Link href={`/agenda/citas/${appointment.id}`}><FileTextIcon />Cita completa</Link></Button>
        </StatusActions>
      </Section>
    </div>
  );
}
