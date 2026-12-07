import Link from 'next/link';
import { getMe } from '../../lib/session';

const ROLE_LABELS = { CLINIC_ADMIN: 'Administrador', DOCTOR: 'Médico', RECEPTIONIST: 'Recepción' } as const;

export default async function HomePage() {
  const { user } = await getMe();
  return (
    <>
      <div className="page-header">
        <div>
          <h1>Hola, {user.firstName}</h1>
          <p className="muted">{ROLE_LABELS[user.role]}</p>
        </div>
      </div>
      <div className="card">
        <h2>Accesos rápidos</h2>
        <p><Link href="/pacientes">Ver pacientes</Link> · <Link href="/pacientes/nuevo">Registrar paciente</Link></p>
      </div>
    </>
  );
}
