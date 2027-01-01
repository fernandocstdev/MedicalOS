import { ApiError, apiFetch } from '@/lib/api-client';
import { requireArcoAdmin } from '@/lib/arco-server';
import { patientDetail, type Patient } from '@/lib/patients';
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
    <div className="mx-auto flex max-w-170 flex-col gap-6.5 text-sm">
      <header>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Registrar solicitud ARCO</h1>
        <p className="text-muted-foreground">Anota cada solicitud que llegue al contacto de privacidad para responderla a tiempo.</p>
      </header>
      <ArcoRequestForm
        today={today}
        initialPatient={patient && { id: patient.id, firstName: patient.firstName, lastName: patient.lastName, phone: patient.phone, detail: patientDetail(patient) }}
        cancelHref={patient ? `/pacientes/${patient.id}` : '/solicitudes-arco'}
      />
    </div>
  );
}
