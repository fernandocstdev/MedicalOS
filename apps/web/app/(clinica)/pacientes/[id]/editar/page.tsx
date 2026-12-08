import { PageHeader } from '@/components/page-header';
import type { Patient } from '@/lib/patients';
import { updatePatient } from '../../actions';
import { PatientForm } from '../../patient-form';
import { loadPatient } from '../load';

const originalValues = (p: Patient): Record<string, string> => ({
  firstName: p.firstName, lastName: p.lastName, dateOfBirth: p.dateOfBirth, sex: p.sex,
  curp: p.curp ?? '', phone: p.phone, email: p.email ?? '', remindersOptOut: p.remindersOptOutAt ? 'on' : '',
});

export default async function EditPatientPage(props: PageProps<'/pacientes/[id]/editar'>) {
  const { id } = await props.params;
  const patient = await loadPatient(id);
  return (
    <>
      <PageHeader title={`Editar a ${patient.firstName} ${patient.lastName}`} />
      <PatientForm
        action={updatePatient.bind(null, patient.id, originalValues(patient))}
        patient={patient}
        cancelHref={`/pacientes/${patient.id}`}
      />
    </>
  );
}
