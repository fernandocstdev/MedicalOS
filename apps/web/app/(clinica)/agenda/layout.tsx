import type { ReactNode } from 'react';
import { AGENDA_ROLES, hasRole } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getMe } from '@/lib/session';
import { AgendaTabs } from './agenda-tabs';

/** Sección Agenda: disponibilidad y médicos. El contador no tiene acceso. */
export default async function AgendaLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (!hasRole(me.user.role, AGENDA_ROLES)) {
    return <Alert><AlertDescription>Tu rol no tiene acceso a la agenda.</AlertDescription></Alert>;
  }
  return (
    <>
      <AgendaTabs />
      {children}
    </>
  );
}
