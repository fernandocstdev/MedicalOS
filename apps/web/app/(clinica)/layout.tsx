import { UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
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
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
          <span className="truncate font-semibold">{me.tenant.name}</span>
          <MainNav isAdmin={hasRole(me.user.role, CLINIC_SETTINGS_ROLES)} />
          <UserButton />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-12">{children}</main>
    </>
  );
}
