import { PageHeader } from '@/components/page-header';
import { createPatient } from '../actions';
import { PatientForm } from '../patient-form';

export default function NewPatientPage() {
  return (
    <>
      <PageHeader title="Registrar paciente" />
      <PatientForm action={createPatient} cancelHref="/pacientes" />
    </>
  );
}
