import type { ReactNode } from 'react';
import { BILLING_READ_ROLES, hasRole } from '@medicalos/types';
import { SectionTabs } from '@/components/section-tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getMe } from '@/lib/session';

/** Sección Cobros: administración, recepción y contabilidad. */
export default async function BillingLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (!hasRole(me.user.role, BILLING_READ_ROLES)) {
    return <Alert><AlertDescription>Tu rol no tiene acceso a los cobros.</AlertDescription></Alert>;
  }
  return (
    <>
      <div className="print:hidden">
        <SectionTabs label="Cobros" tabs={[{ href: '/cobros', label: 'Cobros', exact: true }, { href: '/cobros/caja', label: 'Caja' }]} />
      </div>
      {children}
    </>
  );
}
