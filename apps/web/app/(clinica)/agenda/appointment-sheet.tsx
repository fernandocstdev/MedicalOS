'use client';

import { CalendarClockIcon, ClockIcon, FileTextIcon, NotebookTextIcon, PhoneIcon, StethoscopeIcon, TagIcon, UserIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { createContext, useContext, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import type { UserRoleName } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { canEditAppointment, capitalize, doctorName, encounterAction, formatLongDate, formatTime, initials, localDateOf, todayIn, type Appointment } from '@/lib/agenda';
import { placeLabel, type Branch } from '@/lib/branches';
import { formatPhone } from '@/lib/patients';
import { formatDuration, formatPrice } from '@/lib/services';
import { OpenEncounterButton } from '../consultas/open-button';
import { ACTION_ITEM, StatusActions } from './citas/[id]/status-actions';

interface AgendaInfo {
  timeZone: string;
  /** Momento en que se cargó la agenda */
  now:      string;
  user:     { role: UserRoleName; providerId: string | null };
  /** Sucursales, si la clínica usa varias o tiene consultorios */
  branches: Branch[] | null;
}
const Agenda = createContext<AgendaInfo | null>(null);

/** Lo que necesita el panel de cualquier cita de la agenda. */
export function AgendaProvider({ value, children }: { value: AgendaInfo; children: ReactNode }) {
  return <Agenda value={value}>{children}</Agenda>;
}

/** Cita de la agenda: el clic abre su panel sin salir del calendario; en otra pestaña, su página completa. */
export function AppointmentLink({ appointment, ...props }: { appointment: Appointment } & Omit<ComponentProps<typeof Link>, 'href'>) {
  const [open, setOpen] = useState(false);
  const link = useRef<HTMLAnchorElement>(null);
  return (
    <>
      <Link {...props} ref={link} href={`/agenda/citas/${appointment.id}`} aria-haspopup="dialog" data-selected={open || undefined}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          setOpen(true);
        }} />
      <Sheet open={open} onOpenChange={setOpen}>
        {/* Al cerrar, el foco vuelve a la cita: no hay un Trigger de Radix que lo haga */}
        <SheetContent onCloseAutoFocus={(event) => { event.preventDefault(); link.current?.focus(); }}>
          <AppointmentDetail appointment={appointment} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function Section({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon aria-hidden className="mt-px size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <dt className="mb-1 text-[13px] leading-[1.125rem] text-muted-foreground">{label}</dt>
        <dd className="text-sm wrap-anywhere tabular-nums">{children}</dd>
      </div>
    </div>
  );
}

/** Lo más importante de la cita y qué se puede hacer con ella. */
function AppointmentDetail({ appointment }: { appointment: Appointment }) {
  const { timeZone, now, user, branches } = useContext(Agenda)!;
  const { patient, provider, service, room, branch, reason } = appointment;
  const today = todayIn(timeZone, new Date(now));
  const day   = localDateOf(appointment.startsAt, timeZone);
  const openLabel = encounterAction(appointment, user, today, timeZone);
  const minutes = (Date.parse(appointment.endsAt) - Date.parse(appointment.startsAt)) / 60_000;

  return (
    <>
      <div className="flex items-start gap-3 p-6 pr-16 pb-5">
        <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-medium text-secondary-foreground">{initials(patient)}</span>
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <SheetTitle className="text-lg leading-snug font-semibold tracking-[-0.01em] wrap-anywhere">{patient.firstName} {patient.lastName}</SheetTitle>
          <AppointmentStatusChip status={appointment.status} />
          <SheetDescription className="sr-only">Detalle de la cita</SheetDescription>
        </div>
      </div>

      <dl className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-6">
        <Section icon={ClockIcon} label="Horario">
          {day === today ? 'Hoy' : capitalize(formatLongDate(day))}
          <span className="block text-muted-foreground">{formatTime(appointment.startsAt, timeZone)} a {formatTime(appointment.endsAt, timeZone)} · {formatDuration(minutes)}</span>
          {appointment.arrivedAt && <span className="block text-muted-foreground">Llegó a las {formatTime(appointment.arrivedAt, timeZone)}</span>}
        </Section>
        <Section icon={StethoscopeIcon} label="Médico">
          {doctorName(provider)}
          <span className="block text-muted-foreground">{provider.specialty}</span>
          {branches && <span className="block text-muted-foreground">{placeLabel(branches, { branchId: branch.id, roomId: room?.id ?? null })}</span>}
        </Section>
        <Section icon={NotebookTextIcon} label="Motivo">{reason ?? <span className="text-muted-foreground">Sin motivo registrado</span>}</Section>
        {service && <Section icon={TagIcon} label="Servicio">{service.name}<span className="block text-muted-foreground">{formatPrice(service.price)}</span></Section>}
        <Section icon={PhoneIcon} label="Teléfono"><a href={`tel:${patient.phone}`} className="hover:underline">{formatPhone(patient.phone)}</a></Section>
        {appointment.cancellationReason && <Section icon={FileTextIcon} label="Motivo de la cancelación">{appointment.cancellationReason}</Section>}
      </dl>

      <div className="flex flex-col gap-3 border-t p-4">
        {openLabel && <div className="flex flex-wrap gap-2 [&>button]:h-9 [&>button]:w-full"><OpenEncounterButton target={{ appointmentId: appointment.id }} label={openLabel} /></div>}
        <StatusActions id={appointment.id} status={appointment.status} started={now >= appointment.startsAt} today={day === today} ownEncounter={user.providerId === provider.id}>
          {canEditAppointment(appointment) && <Button asChild variant="ghost" className={ACTION_ITEM}><Link href={`/agenda/citas/${appointment.id}/editar`}><CalendarClockIcon />Reprogramar</Link></Button>}
          <Button asChild variant="ghost" className={ACTION_ITEM}><Link href={`/pacientes/${patient.id}`}><UserIcon />Ficha del paciente</Link></Button>
          <Button asChild variant="ghost" className={ACTION_ITEM}><Link href={`/agenda/citas/${appointment.id}`}><FileTextIcon />Cita completa</Link></Button>
        </StatusActions>
      </div>
    </>
  );
}
