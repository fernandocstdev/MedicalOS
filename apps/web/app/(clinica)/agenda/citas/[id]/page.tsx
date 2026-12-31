import Link from 'next/link';
import { BILLING_READ_ROLES, ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { ChargeList } from '@/components/charge-list';
import { ContextLayout } from '@/components/context-layout';
import { PersonAvatar } from '@/components/person-avatar';
import { Fact, Facts, Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { appointmentMinutes, canEditAppointment, capitalize, doctorName, encounterAction, formatDateTime, formatDay, formatTime, initials, localDateOf, todayIn, type Appointment } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import type { ChargeSummary } from '@/lib/billing';
import { placeLabel, usesPlaces, type Branch } from '@/lib/branches';
import { formatDuration, formatPrice } from '@/lib/services';
import { formatPhone } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { OpenEncounterButton } from '../../../consultas/open-button';
import { loadAppointment } from './load';
import { StatusActions } from './status-actions';

export default async function AppointmentPage(props: PageProps<'/agenda/citas/[id]'>) {
  const { id } = await props.params;
  const [me, appointment, branches] = await Promise.all([getMe(), loadAppointment(id), apiFetch<Branch[]>('/branches')]);
  const timeZone = me.tenant.timezone;
  const { patient, provider } = appointment;
  const { encounter } = appointment;
  const own = me.user.providerId === provider.id;
  const isNurse = me.user.role === 'NURSE';
  const day = localDateOf(appointment.startsAt, timeZone);
  const opensEncounter = encounterAction(appointment, me.user, todayIn(timeZone), timeZone);
  const editable = canEditAppointment(appointment);
  const seesEncounter = encounter !== null && (isNurse || hasRole(me.user.role, ENCOUNTER_WRITE_ROLES));

  const charges = hasRole(me.user.role, BILLING_READ_ROLES)
    ? await apiFetch<ChargeSummary[]>(`/charges?${new URLSearchParams({ appointmentId: appointment.id })}`) : null;

  const { service, arrivedAt, reminderSentAt, cancelledAt, cancellationReason } = appointment;
  const muted = (text: string) => <span className="text-muted-foreground"> · {text}</span>;

  const identity = (
    <div className="flex items-center gap-3">
      <PersonAvatar initials={initials(patient)} className="size-11 text-lg" />
      <div className="min-w-0">
        <h1 className="text-lg font-semibold tracking-[-0.01em] wrap-anywhere">{patient.firstName} {patient.lastName}</h1>
        <p className="text-xs text-muted-foreground tabular-nums">
          <a href={`tel:${patient.phone}`} className="hover:underline">{formatPhone(patient.phone)}</a>. <Link href={`/pacientes/${patient.id}`} className="link">Ver ficha</Link>
        </p>
      </div>
    </div>
  );
  const actions = (
    <>
      <AppointmentStatusChip status={appointment.status} />
      {editable && <Button asChild variant="outline"><Link href={`/agenda/citas/${appointment.id}/editar`}>Cambiar cita</Link></Button>}
      {opensEncounter
        ? <OpenEncounterButton target={{ appointmentId: appointment.id }} label={opensEncounter} />
        : seesEncounter && <Button asChild variant="outline"><Link href={`/consultas/${encounter!.id}`}>Ver consulta</Link></Button>}
    </>
  );
  const aside = (
    <>
      {charges && (
        <Section title="Cobro" action={charges.every((charge) => charge.status === 'CANCELLED') && (
          <Button asChild variant="ghost" size="sm" className="-mr-2"><Link href={`/cobros/nuevo?cita=${appointment.id}`}>Cobrar</Link></Button>
        )}>
          {charges.length === 0 ? <p className="text-muted-foreground">Sin cobro.</p> : <ChargeList charges={charges} timeZone={timeZone} />}
        </Section>
      )}
      <Section title="Seguimiento">
        <Facts>
          <Fact label="Agendada">{formatDateTime(appointment.createdAt, timeZone)}</Fact>
          {reminderSentAt && <Fact label="Recordatorio enviado">{formatDateTime(reminderSentAt, timeZone)}</Fact>}
          {arrivedAt && <Fact label="Llegó">{formatDateTime(arrivedAt, timeZone)}</Fact>}
          {cancelledAt && <Fact label="Cancelada">{formatDateTime(cancelledAt, timeZone)}</Fact>}
          {cancellationReason && <Fact label="Se canceló por">{cancellationReason}</Fact>}
        </Facts>
      </Section>
    </>
  );

  return (
    <ContextLayout identity={identity} actions={actions} aside={aside} asideLabel="Cobro y seguimiento">
      <Section title="Motivo"><p className="wrap-anywhere">{appointment.reason ?? 'Sin motivo registrado'}</p></Section>
      <Section title="Cita" action={<Link href={`/agenda?${new URLSearchParams({ fecha: day, medico: provider.id })}`} className="link text-xs text-muted-foreground">Ver en la agenda</Link>}>
        <Facts className="mb-3">
          <Fact label="Día">{capitalize(formatDay(day))}</Fact>
          <Fact label="Hora">{formatTime(appointment.startsAt, timeZone)} a {formatTime(appointment.endsAt, timeZone)}{muted(formatDuration(appointmentMinutes(appointment)))}</Fact>
          <Fact label="Médico">{doctorName(provider)}{muted(provider.specialty)}</Fact>
          {usesPlaces(branches) && <Fact label="Lugar">{placeLabel(branches, { branchId: appointment.branch.id, roomId: appointment.room?.id ?? null })}</Fact>}
          {service && <Fact label="Servicio">{service.name}{muted(formatPrice(service.price))}</Fact>}
        </Facts>
        <StatusActions id={appointment.id} status={appointment.status} started={new Date() >= new Date(appointment.startsAt)}
          today={day === todayIn(timeZone)} ownEncounter={own} />
      </Section>
    </ContextLayout>
  );
}
