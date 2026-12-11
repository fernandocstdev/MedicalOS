import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BILLING_WRITE_ROLES, hasRole } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Appointment } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import type { ChargeSummary } from '@/lib/billing';
import { activeBranches, type Branch } from '@/lib/branches';
import type { PatientSummary } from '@/lib/patients';
import type { Service } from '@/lib/services';
import { getMe } from '@/lib/session';
import { ChargeForm } from './charge-form';

async function load<T>(path: string): Promise<T> {
  try {
    return await apiFetch<T>(path);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}

/** Cobro de una cita (`?cita=`), de un paciente (`?paciente=`) o en blanco. */
export default async function NewChargePage(props: PageProps<'/cobros/nuevo'>) {
  const [{ cita, paciente }, me] = await Promise.all([props.searchParams, getMe()]);
  if (!hasRole(me.user.role, BILLING_WRITE_ROLES)) redirect('/cobros');

  const appointmentId = typeof cita === 'string' ? cita : null;
  const [services, branches, appointment, charges, patient] = await Promise.all([
    apiFetch<Service[]>('/services'),
    apiFetch<Branch[]>('/branches').then(activeBranches),
    appointmentId ? load<Appointment>(`/appointments/${encodeURIComponent(appointmentId)}`) : null,
    appointmentId ? load<ChargeSummary[]>(`/charges?${new URLSearchParams({ appointmentId })}`) : [],
    typeof paciente === 'string' ? load<PatientSummary>(`/patients/${encodeURIComponent(paciente)}`) : null,
  ]);
  const existing = charges.find((charge) => charge.status !== 'CANCELLED');
  if (existing) redirect(`/cobros/${existing.id}`);

  const active = services.filter((service) => service.isActive);
  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href={appointment ? `/agenda/citas/${appointment.id}` : patient ? `/pacientes/${patient.id}` : '/cobros'}>
          <ArrowLeftIcon /> {appointment ? 'Cita' : patient ? 'Ficha del paciente' : 'Cobros'}
        </Link>
      </Button>
      <PageHeader title="Nuevo cobro" description={appointment ? `${appointment.patient.firstName} ${appointment.patient.lastName}` : undefined} />
      <Card>
        <CardContent>
          <ChargeForm
            appointmentId={appointment?.id ?? null}
            patient={patient && { id: patient.id, firstName: patient.firstName, lastName: patient.lastName, dateOfBirth: patient.dateOfBirth, sex: patient.sex, phone: patient.phone }}
            initialServiceId={active.find((service) => service.id === appointment?.service?.id)?.id ?? null}
            services={active.map(({ id, name, price }) => ({ id, name, price }))}
            branches={appointment ? [] : branches.map(({ id, name }) => ({ id, name }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
