import { UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AGENDA_ROLES, CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ApiError } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import { MainNav } from './main-nav';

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
      return (
        <main className="mx-auto max-w-5xl px-4 py-6">
          <Alert variant="destructive"><AlertDescription>{ACCESS_ERRORS[error.status]}</AlertDescription></Alert>
        </main>
      );
    }
    throw error;
  }

  return (
    <>
      <header className="sticky top-0 z-10 border-b bg-card">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:gap-6">
          <span className="hidden max-w-48 truncate font-semibold sm:block">{me.tenant.name}</span>
          <MainNav isAdmin={hasRole(me.user.role, CLINIC_SETTINGS_ROLES)} showAgenda={hasRole(me.user.role, AGENDA_ROLES)} />
          <UserButton />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-12">{children}</main>
    </>
  );
}
