import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api-client';
import { requireArcoAdmin } from '@/lib/arco-server';
import type { Patient } from '@/lib/patients';
import { ArcoRequestForm } from './arco-request-form';

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/** Registrar una solicitud ARCO; desde la ficha del paciente llega con `?paciente=`. */
export default async function NewArcoRequestPage(props: PageProps<'/solicitudes-arco/nueva'>) {
  const params = await props.searchParams;
  const { today } = await requireArcoAdmin();

  const patient = typeof params.paciente === 'string' && UUID.test(params.paciente)
    ? await apiFetch<Patient>(`/patients/${params.paciente}`).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      })
    : null;

  return (
    <div className="max-w-2xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/solicitudes-arco"><ArrowLeftIcon /> Solicitudes ARCO</Link>
      </Button>
      <PageHeader
        title="Registrar solicitud ARCO"
        description="Anota cada solicitud que llegue al contacto de privacidad para responderla a tiempo."
      />
      <ArcoRequestForm
        today={today}
        initialPatient={patient && {
          id: patient.id, firstName: patient.firstName, lastName: patient.lastName,
          dateOfBirth: patient.dateOfBirth, sex: patient.sex, phone: patient.phone,
        }}
      />
    </div>
  );
}
