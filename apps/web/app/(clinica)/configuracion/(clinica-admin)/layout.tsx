import type { ReactNode } from 'react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getMe } from '@/lib/session';

/** Configuración de la clínica (sucursales, servicios, aviso de privacidad): solo administradores. */
export default async function ClinicSettingsLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (!hasRole(me.user.role, CLINIC_SETTINGS_ROLES)) {
    return <Alert><AlertDescription>Solo un administrador puede cambiar la configuración de la clínica.</AlertDescription></Alert>;
  }
  return children;
}
