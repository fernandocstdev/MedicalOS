import Link from 'next/link';

export default function PatientNotFound() {
  return (
    <div className="card empty">
      <p>Este paciente no existe o fue dado de baja.</p>
      <Link href="/pacientes" className="btn">Volver a pacientes</Link>
    </div>
  );
}
