import { updatePatient } from '../../actions';
import { PatientForm } from '../../patient-form';
import type { Patient } from '../../../../../lib/patients';
import { loadPatient } from '../load';

const originalValues = (p: Patient): Record<string, string> => ({
  firstName: p.firstName, lastName: p.lastName, dateOfBirth: p.dateOfBirth, sex: p.sex,
  curp: p.curp ?? '', phone: p.phone, email: p.email ?? '',
});

export default async function EditPatientPage(props: PageProps<'/pacientes/[id]/editar'>) {
  const { id } = await props.params;
  const patient = await loadPatient(id);
  return (
    <>
      <div className="page-header"><h1>Editar a {patient.firstName} {patient.lastName}</h1></div>
      <PatientForm action={updatePatient.bind(null, patient.id, originalValues(patient))} patient={patient} cancelHref={`/pacientes/${patient.id}`} />
    </>
  );
}
