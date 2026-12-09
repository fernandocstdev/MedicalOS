import { PageHeader } from '@/components/page-header';
import { patientFormValues } from '@/lib/patients';
import { updatePatient } from '../../actions';
import { PatientForm } from '../../patient-form';
import { loadPatient } from '../load';

export default async function EditPatientPage(props: PageProps<'/pacientes/[id]/editar'>) {
  const { id } = await props.params;
  const patient = await loadPatient(id);
  return (
    <>
      <PageHeader title={`Editar a ${patient.firstName} ${patient.lastName}`} />
      <PatientForm
        action={updatePatient.bind(null, patient.id, patientFormValues(patient))}
        patient={patient}
        cancelHref={`/pacientes/${patient.id}`}
      />
    </>
  );
}
