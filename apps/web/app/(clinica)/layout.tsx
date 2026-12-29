import { auth } from '@clerk/nextjs/server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AGENDA_ROLES, BILLING_READ_ROLES, CLINIC_SETTINGS_ROLES, hasRole, INCOME_REPORT_ROLES, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { initials } from '@/lib/agenda';
import { ApiError, isRootPortal } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import { ClinicShell } from './clinic-shell';
import { SubscriptionNotice } from './subscription-notice';

const ACCESS_ERRORS: Record<number, string> = {
  403: 'Tu cuenta no tiene acceso a esta clínica.',
  404: 'No encontramos esta clínica. Revisa la dirección.',
};

/** Marco de las pantallas de la clínica: exige organización activa y acceso al tenant. */
export default async function ClinicLayout({ children }: { children: ReactNode }) {
  // Sin subdominio de clínica es el portal de la cuenta: elegir clínica o registrar una
  if (await isRootPortal()) redirect('/cuenta');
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
    <ClinicShell
      tenantName={me.tenant.name}
      userName={`${me.user.firstName} ${me.user.lastName}`}
      userInitials={initials(me.user)}
      isAdmin={hasRole(me.user.role, CLINIC_SETTINGS_ROLES)}
      showAgenda={hasRole(me.user.role, AGENDA_ROLES)}
      showBilling={hasRole(me.user.role, BILLING_READ_ROLES)}
      showReports={hasRole(me.user.role, INCOME_REPORT_ROLES)}
      canOpenRecords={hasRole(me.user.role, PATIENT_RECORD_ROLES)}
      notice={<SubscriptionNotice tenant={me.tenant} isAdmin={hasRole(me.user.role, CLINIC_SETTINGS_ROLES)} />}
      sidebarCollapsed={(await cookies()).get('sidebar')?.value === 'collapsed'}
    >
      {children}
    </ClinicShell>
  );
}
