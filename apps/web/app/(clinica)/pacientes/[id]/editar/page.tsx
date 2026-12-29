import { patientFormValues } from '@/lib/patients';
import { updatePatient } from '../../actions';
import { PatientForm } from '../../patient-form';
import { loadPatient } from '../load';

export default async function EditPatientPage(props: PageProps<'/pacientes/[id]/editar'>) {
  const { id } = await props.params;
  const patient = await loadPatient(id);
  return (
    <PatientForm
      title={`Editar a ${patient.firstName} ${patient.lastName}`}
      action={updatePatient.bind(null, patient.id, patientFormValues(patient))}
      patient={patient}
      cancelHref={`/pacientes/${patient.id}?vista=datos`}
    />
  );
}
