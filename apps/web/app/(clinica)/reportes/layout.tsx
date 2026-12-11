import type { ReactNode } from 'react';
import { ACTIVITY_REPORT_ROLES, hasRole, INCOME_REPORT_ROLES } from '@medicalos/types';
import { SectionTabs } from '@/components/section-tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getMe } from '@/lib/session';

export default async function ReportsLayout({ children }: { children: ReactNode }) {
  const { user } = await getMe();
  if (!hasRole(user.role, INCOME_REPORT_ROLES)) {
    return <Alert><AlertDescription>Tu rol no tiene acceso a los reportes.</AlertDescription></Alert>;
  }
  return (
    <>
      {hasRole(user.role, ACTIVITY_REPORT_ROLES) && (
        <div className="print:hidden">
          <SectionTabs label="Reportes" tabs={[{ href: '/reportes', label: 'Ingresos', exact: true }, { href: '/reportes/actividad', label: 'Actividad' }]} />
        </div>
      )}
      {children}
    </>
  );
}
