'use client';

import { CalendarDaysIcon, ClockIcon, MapPinIcon, NotebookTextIcon, PhoneIcon, StethoscopeIcon, TagIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import type { UserRoleName } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { Button } from '@/components/ui/button';
import { capitalize, doctorName, encounterAction, formatLongDate, formatTime, localDateOf, todayIn, type Appointment } from '@/lib/agenda';
import { placeLabel, type Branch } from '@/lib/branches';
import { formatPhone } from '@/lib/patients';
import { formatDuration } from '@/lib/services';
import { OpenEncounterButton } from '../consultas/open-button';
import { StatusActions } from './citas/[id]/status-actions';

const Selection = createContext<{ selected?: string; select?: (id: string) => void }>({});

/** Cita elegida en el calendario: se ve en el panel de al lado, sin salir de la agenda. `enabled`: la vista tiene panel. */
export function SelectionProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [selected, select] = useState<string>();
  return <Selection value={enabled ? { selected, select } : {}}>{children}</Selection>;
}

/**
 * Enlace a una cita. Donde se ve el panel (`xl`), el clic la muestra ahí; en pantallas chicas, en la vista de mes
 * o al abrirla en otra pestaña, va a su página.
 */
export function AppointmentLink({ id, ...props }: { id: string } & Omit<ComponentProps<typeof Link>, 'href' | 'id'>) {
  const { selected, select } = useContext(Selection);
  return (
    <Link {...props} href={`/agenda/citas/${id}`} data-selected={selected === id || undefined}
      onClick={(event) => {
        if (!select || event.metaKey || event.ctrlKey || event.shiftKey || !window.matchMedia('(min-width: 80rem)').matches) return;
        event.preventDefault();
        select(id);
      }} />
  );
}

interface PanelProps {
  appointments: Appointment[];
  /** La que se muestra mientras no se elige otra: la siguiente por atender */
  nextId?:      string;
  timeZone:     string;
  /** Momento en que se cargó la agenda */
  now:          string;
  user:         { role: UserRoleName; providerId: string | null };
  /** Sucursales, si la clínica usa varias o tiene consultorios */
  branches:     Branch[] | null;
}

/** Detalle de la cita elegida, con sus acciones. */
export function SelectedAppointment({ appointments, nextId, timeZone, now, user, branches }: PanelProps) {
  const { selected } = useContext(Selection);
  const chosen = appointments.find((item) => item.id === selected);
  const appointment = chosen ?? appointments.find((item) => item.id === nextId);
  if (!appointment) {
    return <p className="p-5 text-sm text-muted-foreground">Elige una cita para ver su detalle aquí.</p>;
  }

  const { patient, provider, service, room, branch, reason } = appointment;
  const today = todayIn(timeZone, new Date(now));
  const day   = localDateOf(appointment.startsAt, timeZone);
  const openLabel = encounterAction(appointment, user, today, timeZone);
  const minutes = (Date.parse(appointment.endsAt) - Date.parse(appointment.startsAt)) / 60_000;
  const facts: [LucideIcon, string, ReactNode][] = [
    [CalendarDaysIcon, 'Fecha', day === today ? 'Hoy' : capitalize(formatLongDate(day))],
    [ClockIcon, 'Horario', `${formatTime(appointment.startsAt, timeZone)} – ${formatTime(appointment.endsAt, timeZone)} · ${formatDuration(minutes)}`],
    [StethoscopeIcon, 'Médico', doctorName(provider)],
    [PhoneIcon, 'Teléfono', <a key="phone" href={`tel:${patient.phone}`} className="hover:underline">{formatPhone(patient.phone)}</a>],
  ];
  if (branches) facts.push([MapPinIcon, 'Lugar', placeLabel(branches, { branchId: branch.id, roomId: room?.id ?? null })]);
  if (service) facts.push([TagIcon, 'Servicio', service.name]);
  if (reason) facts.push([NotebookTextIcon, 'Motivo', <span key="reason" className="line-clamp-4">{reason}</span>]);

  return (
    <section aria-label={chosen ? 'Cita elegida' : 'Siguiente cita'} className="flex flex-col gap-4 p-5">
      <div aria-live="polite">
        <p className="mb-1 text-xs text-muted-foreground">{chosen ? 'Cita elegida' : 'Siguiente cita'}</p>
        <h2 className="mb-2 text-base leading-snug font-semibold wrap-anywhere">{patient.firstName} {patient.lastName}</h2>
        <AppointmentStatusChip status={appointment.status} />
      </div>
      <dl className="flex flex-col gap-2.5 text-sm">
        {facts.map(([Icon, label, value]) => (
          <div key={label} className="flex gap-2.5">
            <dt className="shrink-0 pt-0.5"><Icon aria-hidden className="size-4 text-muted-foreground" strokeWidth={1.75} /><span className="sr-only">{label}</span></dt>
            <dd className="min-w-0 wrap-anywhere tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-2 border-t pt-4">
        {openLabel && <div className="flex flex-wrap"><OpenEncounterButton key={appointment.id} target={{ appointmentId: appointment.id }} label={openLabel} /></div>}
        <StatusActions key={appointment.id} id={appointment.id} status={appointment.status} started={now >= appointment.startsAt}
          today={day === today} ownEncounter={user.providerId === provider.id} />
        <Button asChild variant="ghost" className="-ml-4 self-start"><Link href={`/agenda/citas/${appointment.id}`}>Ver cita completa</Link></Button>
      </div>
    </section>
  );
}
