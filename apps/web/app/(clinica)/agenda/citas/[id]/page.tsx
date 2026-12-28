import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { BILLING_READ_ROLES, ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { ChargeList } from '@/components/charge-list';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { canEditAppointment, capitalize, doctorName, encounterAction, formatAppointmentDate, formatDateTime, formatTime, localDateOf, todayIn, type Appointment } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import type { ChargeSummary } from '@/lib/billing';
import { placeLabel, usesPlaces, type Branch } from '@/lib/branches';
import { formatPrice } from '@/lib/services';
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

  const details: [string, React.ReactNode][] = [
    ['Paciente', (
      <Link key="p" href={`/pacientes/${patient.id}`} className="font-medium text-primary hover:underline">
        {patient.firstName} {patient.lastName}
      </Link>
    )],
    ['Teléfono', <span key="t" className="tabular-nums">{formatPhone(patient.phone)}</span>],
    ['Médico', `${doctorName(provider)} · ${provider.specialty}`],
    ['Horario', `${formatTime(appointment.startsAt, timeZone)} – ${formatTime(appointment.endsAt, timeZone)}`],
    ...(usesPlaces(branches)
      ? [['Lugar', placeLabel(branches, { branchId: appointment.branch.id, roomId: appointment.room?.id ?? null })] as [string, string]]
      : []),
    ...(appointment.service
      ? [['Servicio', `${appointment.service.name} · ${formatPrice(appointment.service.price)}`] as [string, string]]
      : []),
    ['Motivo', appointment.reason ?? '—'],
    ['Agendada', formatDateTime(appointment.createdAt, timeZone)],
  ];
  if (appointment.reminderSentAt) details.push(['Recordatorio', `Enviado el ${formatDateTime(appointment.reminderSentAt, timeZone)}`]);
  if (appointment.arrivedAt) details.push(['Llegó', formatDateTime(appointment.arrivedAt, timeZone)]);
  if (appointment.status === 'CANCELLED') {
    details.push(['Cancelada', `${appointment.cancelledAt ? formatDateTime(appointment.cancelledAt, timeZone) : ''}${appointment.cancellationReason ? ` · ${appointment.cancellationReason}` : ''}`]);
  }

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href={`/agenda?${new URLSearchParams({ fecha: day, medico: provider.id })}`}><ArrowLeftIcon /> Agenda</Link>
      </Button>
      <PageHeader
        title={capitalize(formatAppointmentDate(appointment.startsAt, timeZone))}
        description={<span className="inline-flex flex-wrap items-center gap-2">{patient.firstName} {patient.lastName} · {doctorName(provider)} <AppointmentStatusChip status={appointment.status} /></span>}
      />

      <div className="flex flex-col gap-4">
        {(opensEncounter || seesEncounter || editable) && (
          <div className="flex flex-wrap gap-2">
            {opensEncounter ? (
              <OpenEncounterButton target={{ appointmentId: appointment.id }} label={opensEncounter} />
            ) : seesEncounter && (
              <Button asChild variant="outline"><Link href={`/consultas/${encounter!.id}`}>Ver consulta</Link></Button>
            )}
            {editable && <Button asChild variant="outline"><Link href={`/agenda/citas/${appointment.id}/editar`}>Editar o reprogramar</Link></Button>}
          </div>
        )}
        <StatusActions id={appointment.id} status={appointment.status} started={new Date() >= new Date(appointment.startsAt)}
          today={day === todayIn(timeZone)} ownEncounter={own} />

        <Card>
          <CardHeader><CardTitle>Detalle de la cita</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-sm wrap-anywhere">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        {charges && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>Cobro</CardTitle>
              {charges.every((charge) => charge.status === 'CANCELLED') && (
                <Button asChild variant="outline" size="sm"><Link href={`/cobros/nuevo?cita=${appointment.id}`}>Cobrar</Link></Button>
              )}
            </CardHeader>
            <CardContent>
              {charges.length === 0 ? <p className="text-sm text-muted-foreground">Sin cobro.</p> : <ChargeList charges={charges} timeZone={timeZone} />}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
