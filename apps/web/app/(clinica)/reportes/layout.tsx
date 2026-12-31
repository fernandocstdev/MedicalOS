import type { ReactNode } from 'react';
import { hasRole, INCOME_REPORT_ROLES } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getMe } from '@/lib/session';

/** Sección Reportes: administración y contabilidad. */
export default async function ReportsLayout({ children }: { children: ReactNode }) {
  const { user } = await getMe();
  if (!hasRole(user.role, INCOME_REPORT_ROLES)) {
    return <Alert><AlertDescription>Tu rol no tiene acceso a los reportes.</AlertDescription></Alert>;
  }
  return <div className="flex flex-col gap-6.5 text-sm">{children}</div>;
}
