import { createPatient } from '../actions';
import { PatientForm } from '../patient-form';

export default function NewPatientPage() {
  return (
    <>
      <div className="page-header"><h1>Registrar paciente</h1></div>
      <PatientForm action={createPatient} cancelHref="/pacientes" />
    </>
  );
}
