import { UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { ApiError } from '../../lib/api-client';
import { getMe } from '../../lib/session';

const ACCESS_ERRORS: Record<number, string> = {
  403: 'Tu cuenta no tiene acceso a esta clínica.',
  404: 'No encontramos esta clínica. Revisa la dirección.',
};

/** Marco de las pantallas de la clínica: exige organización activa y acceso al tenant. */
export default async function ClinicLayout({ children }: { children: ReactNode }) {
  const { orgId } = await auth();
  if (!orgId) redirect('/seleccionar-clinica');

  let me;
  try {
    me = await getMe();
  } catch (error) {
    if (error instanceof ApiError && ACCESS_ERRORS[error.status]) {
      return <main className="main"><p className="alert">{ACCESS_ERRORS[error.status]}</p></main>;
    }
    throw error;
  }

  return (
    <>
      <header className="topbar">
        <span className="brand">{me.tenant.name}</span>
        <nav>
          <Link href="/">Inicio</Link>
          <Link href="/pacientes">Pacientes</Link>
        </nav>
        <UserButton />
      </header>
      <main className="main">{children}</main>
    </>
  );
}
