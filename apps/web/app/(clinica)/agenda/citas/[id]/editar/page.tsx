import { redirect } from 'next/navigation';
import {
  appointmentMinutes, canEditAppointment, doctorName, formatAppointmentDate, localDateOf, todayIn, withCurrentSlot, type Provider,
} from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { usesPlaces, type Branch } from '@/lib/branches';
import type { Service } from '@/lib/services';
import { getMe } from '@/lib/session';
import { loadCalendar, loadSlots } from '../../actions';
import { AppointmentForm } from '../../nueva/appointment-form';
import { loadAppointment } from '../load';

/** Editar o reprogramar una cita, antes de que llegue el paciente. */
export default async function EditAppointmentPage(props: PageProps<'/agenda/citas/[id]/editar'>) {
  const { id } = await props.params;
  const [me, appointment, active, branches, services] = await Promise.all([
    getMe(), loadAppointment(id), apiFetch<Provider[]>('/providers'), apiFetch<Branch[]>('/branches'), apiFetch<Service[]>('/services'),
  ]);
  if (!canEditAppointment(appointment)) redirect(`/agenda/citas/${appointment.id}`);

  const timeZone = me.tenant.timezone;
  const { patient, provider } = appointment;
  const date  = localDateOf(appointment.startsAt, timeZone);
  const [free, calendar] = await Promise.all([
    loadSlots(provider.id, date, '', { id: appointment.id, duration: appointmentMinutes(appointment) }), loadCalendar(provider.id),
  ]);
  const providers = active.map((item) => ({ id: item.id, name: doctorName(item), specialty: item.specialty, defaultDuration: item.defaultDuration }));
  // El médico de la cita pudo desactivarse: se muestra para poder pasarla a otro
  if (!providers.some((item) => item.id === provider.id)) {
    providers.unshift({ id: provider.id, name: doctorName(provider), specialty: provider.specialty, defaultDuration: appointmentMinutes(appointment) });
  }

  return (
    <AppointmentForm
      title="Cambiar cita"
      description={`Ahora: ${formatAppointmentDate(appointment.startsAt, timeZone)}`}
      appointment={appointment}
      providers={providers}
      services={services.filter((service) => service.isActive)}
      timeZone={timeZone}
      today={todayIn(timeZone)}
      initial={{ providerId: provider.id, date, startsAt: appointment.startsAt }}
      initialCalendar={calendar}
      cancelHref={`/agenda/citas/${appointment.id}`}
      initialSlots={withCurrentSlot(free, appointment, date, timeZone)}
      branches={usesPlaces(branches) ? branches : null}
      initialPatient={{ id: patient.id, firstName: patient.firstName, lastName: patient.lastName, phone: patient.phone }}
    />
  );
}
