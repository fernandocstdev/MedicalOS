import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { doctorName, localDateOf, todayIn, type Availability, type Provider } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { usesPlaces, type Branch } from '@/lib/branches';
import type { Service } from '@/lib/services';
import type { Patient } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { AppointmentForm } from './appointment-form';

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Agendar una cita. Llega desde un espacio libre del calendario (`medico` + `inicio`),
 * desde el botón "Agendar cita" (`medico`, `fecha`) o desde la ficha del paciente (`paciente`).
 */
export default async function NewAppointmentPage(props: PageProps<'/agenda/citas/nueva'>) {
  const params = await props.searchParams;
  const [me, providers, branches, services] = await Promise.all([
    getMe(), apiFetch<Provider[]>('/providers'), apiFetch<Branch[]>('/branches'), apiFetch<Service[]>('/services'),
  ]);
  const timeZone = me.tenant.timezone;
  const today    = todayIn(timeZone);

  const inicio = typeof params.inicio === 'string' && !Number.isNaN(Date.parse(params.inicio)) ? params.inicio : '';
  const own    = providers.find((provider) => provider.userId === me.user.id);
  const provider = providers.find((item) => item.id === params.medico) ?? own ?? (providers.length === 1 ? providers[0] : undefined);
  const date = inicio
    ? localDateOf(inicio, timeZone)
    : typeof params.fecha === 'string' && DATE.test(params.fecha) && params.fecha >= today ? params.fecha : today;

  const [slots, patient] = await Promise.all([
    provider
      ? apiFetch<Availability>(`/providers/${provider.id}/availability?${new URLSearchParams({ date })}`).then((a) => a.slots)
      : Promise.resolve([]),
    typeof params.paciente === 'string' && UUID.test(params.paciente)
      ? apiFetch<Patient>(`/patients/${params.paciente}`).catch((error) => {
          if (error instanceof ApiError && error.status === 404) return null;
          throw error;
        })
      : Promise.resolve(null),
  ]);
  // El espacio elegido en el calendario solo se preselecciona si sigue libre
  const startsAt = slots.find((slot) => Date.parse(slot.startsAt) === Date.parse(inicio))?.startsAt ?? '';

  return (
    <div className="max-w-2xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/agenda"><ArrowLeftIcon /> Agenda</Link>
      </Button>
      <PageHeader title="Agendar cita" description="Los horarios están en la hora de la clínica." />
      <AppointmentForm
        providers={providers.map((item) => ({
          id: item.id, name: `${doctorName(item)} · ${item.specialty}`, defaultDuration: item.defaultDuration,
        }))}
        services={services.filter((service) => service.isActive)}
        timeZone={timeZone}
        today={today}
        initial={{ providerId: provider?.id ?? '', date, startsAt }}
        initialSlots={slots}
        branches={usesPlaces(branches) ? branches : null}
        initialPatient={patient && {
          id: patient.id, firstName: patient.firstName, lastName: patient.lastName,
          dateOfBirth: patient.dateOfBirth, sex: patient.sex, phone: patient.phone,
        }}
      />
    </div>
  );
}
