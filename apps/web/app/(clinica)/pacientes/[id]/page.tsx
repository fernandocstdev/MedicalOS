import { ArrowLeftIcon, FileDownIcon } from 'lucide-react';
import Link from 'next/link';
import { AGENDA_ROLES, ARCO_REQUEST_TYPE_LABELS, ARCO_ROLES, hasRole, PATIENT_DELETE_ROLES } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { ArcoStatusChip, DeadlineChip } from '@/components/arco-status';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, doctorName, formatAppointmentDate, localDateOf, todayIn, type Appointment, type AppointmentStatus } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import type { ArcoRequest } from '@/lib/arco';
import { ageFrom, formatDate, formatPhone, SEX_LABELS } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { DeletePatientButton } from './delete-button';
import { loadPatient } from './load';

const OPEN_STATUSES: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'WAITING', 'IN_PROGRESS'];

export default async function PatientPage(props: PageProps<'/pacientes/[id]'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);
  const usesAgenda = hasRole(me.user.role, AGENDA_ROLES);
  const handlesArco = hasRole(me.user.role, ARCO_ROLES);
  const [appointments, arcoRequests] = await Promise.all([
    usesAgenda
      ? apiFetch<Appointment[]>(`/appointments?${new URLSearchParams({ patientId: patient.id })}`)
      : Promise.resolve([]),
    handlesArco
      ? apiFetch<ArcoRequest[]>(`/arco-requests?${new URLSearchParams({ patientId: patient.id })}`)
      : Promise.resolve([]),
  ]);
  const today = todayIn(me.tenant.timezone);
  // Instantes (aceptación, oposición, alta) → fecha en la zona de la clínica, no en UTC
  const localDay = (iso: string) => formatDate(localDateOf(iso, me.tenant.timezone));
  const now = Date.now();
  // Próximas: las que siguen abiertas y no han terminado (la más cercana arriba); el resto es historial
  const upcoming = appointments
    .filter((a) => Date.parse(a.endsAt) >= now && OPEN_STATUSES.includes(a.status))
    .reverse();
  const past     = appointments.filter((a) => !upcoming.includes(a)).slice(0, 10);

  const details = [
    ['Fecha de nacimiento', formatDate(patient.dateOfBirth)],
    ['Teléfono', formatPhone(patient.phone)],
    ['Correo', patient.email ?? '—'],
    ['CURP', patient.curp ?? '—'],
    ['Aviso de privacidad', patient.consentGivenAt ? `Aceptado el ${localDay(patient.consentGivenAt)}` : 'Sin registro'],
    ['Recordatorios y avisos', patient.remindersOptOutAt ? `Se opuso el ${localDay(patient.remindersOptOutAt)}` : 'Los acepta'],
    ['Registrado', localDay(patient.createdAt)],
  ] as const;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/pacientes"><ArrowLeftIcon /> Pacientes</Link>
      </Button>
      <PageHeader
        title={`${patient.firstName} ${patient.lastName}`}
        description={`${ageFrom(patient.dateOfBirth)} años · ${SEX_LABELS[patient.sex]}`}
        actions={
          <>
            {usesAgenda && (
              <Button asChild><Link href={`/agenda/citas/nueva?paciente=${patient.id}`}>Agendar cita</Link></Button>
            )}
            <Button asChild variant="outline"><Link href={`/pacientes/${patient.id}/editar`}>Editar</Link></Button>
            {hasRole(me.user.role, PATIENT_DELETE_ROLES) && <DeletePatientButton id={patient.id} />}
          </>
        }
      />

      <Card>
        <CardHeader><CardTitle>Datos generales</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {details.map(([label, text]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {usesAgenda && (
        <Card className="mt-4">
          <CardHeader><CardTitle>Citas</CardTitle></CardHeader>
          <CardContent>
            {appointments.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin citas registradas.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {[['Próximas', upcoming], ['Anteriores', past]].map(([label, items]) =>
                  (items as Appointment[]).length > 0 && (
                    <section key={label as string}>
                      <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{label as string}</h3>
                      <ul className="flex flex-col divide-y">
                        {(items as Appointment[]).map((appointment) => (
                          <li key={appointment.id}>
                            <Link href={`/agenda/citas/${appointment.id}`}
                              className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
                              <span>
                                {capitalize(formatAppointmentDate(appointment.startsAt, me.tenant.timezone))}
                                <span className="text-muted-foreground"> · {doctorName(appointment.provider)}</span>
                              </span>
                              <AppointmentStatusChip status={appointment.status} />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {handlesArco && (
        <Card className="mt-4">
          <CardHeader><CardTitle>Privacidad (derechos ARCO)</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/pacientes/${patient.id}/datos`}><FileDownIcon /> Datos del paciente</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/solicitudes-arco/nueva?paciente=${patient.id}`}>Registrar solicitud ARCO</Link>
              </Button>
            </div>
            {arcoRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin solicitudes ARCO.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {arcoRequests.map((request) => (
                  <li key={request.id}>
                    <Link href={`/solicitudes-arco/${request.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
                      <span>
                        {ARCO_REQUEST_TYPE_LABELS[request.type]}
                        <span className="text-muted-foreground"> · recibida el {formatDate(request.receivedOn)}</span>
                      </span>
                      <span className="flex flex-wrap gap-2">
                        {request.status === 'PENDING' && <DeadlineChip dueOn={request.dueOn} today={today} />}
                        <ArcoStatusChip status={request.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
