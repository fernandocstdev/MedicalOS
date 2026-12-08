import { redirect } from 'next/navigation';
import { hasRole, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { getMe } from '@/lib/session';
import { createPatient } from '../actions';
import { PatientForm } from '../patient-form';

export default async function NewPatientPage() {
  const me = await getMe();
  if (!hasRole(me.user.role, PATIENT_RECORD_ROLES)) redirect('/pacientes');
  return (
    <>
      <PageHeader title="Registrar paciente" />
      <PatientForm action={createPatient} cancelHref="/pacientes" />
    </>
  );
}
