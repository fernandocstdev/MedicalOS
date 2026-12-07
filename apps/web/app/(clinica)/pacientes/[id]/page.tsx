import Link from 'next/link';
import { getMe } from '../../../../lib/session';
import { ageFrom, formatDate, formatPhone, SEX_LABELS } from '../../../../lib/patients';
import { DeletePatientButton } from './delete-button';
import { loadPatient } from './load';

export default async function PatientPage(props: PageProps<'/pacientes/[id]'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);

  return (
    <>
      <p><Link href="/pacientes">← Pacientes</Link></p>
      <div className="page-header">
        <div>
          <h1>{patient.firstName} {patient.lastName}</h1>
          <p className="muted">{ageFrom(patient.dateOfBirth)} años · {SEX_LABELS[patient.sex]}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link href={`/pacientes/${patient.id}/editar`} className="btn">Editar</Link>
          {me.user.role === 'CLINIC_ADMIN' && <DeletePatientButton id={patient.id} />}
        </div>
      </div>

      <section className="card">
        <h2>Datos generales</h2>
        <dl className="details">
          <div><dt>Fecha de nacimiento</dt><dd>{formatDate(patient.dateOfBirth)}</dd></div>
          <div><dt>Teléfono</dt><dd>{formatPhone(patient.phone)}</dd></div>
          <div><dt>Correo</dt><dd>{patient.email ?? '—'}</dd></div>
          <div><dt>CURP</dt><dd>{patient.curp ?? '—'}</dd></div>
          <div><dt>Aviso de privacidad</dt><dd>{patient.consentGivenAt ? `Aceptado el ${formatDate(patient.consentGivenAt)}` : 'Sin registro'}</dd></div>
          <div><dt>Registrado</dt><dd>{formatDate(patient.createdAt)}</dd></div>
        </dl>
      </section>
    </>
  );
}
