import type { ReactNode } from 'react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { SectionTabs } from '@/components/section-tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getMe } from '@/lib/session';

/** Configuración de la clínica: solo administradores. */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (!hasRole(me.user.role, CLINIC_SETTINGS_ROLES)) {
    return <Alert><AlertDescription>Solo un administrador puede cambiar la configuración de la clínica.</AlertDescription></Alert>;
  }
  return (
    <>
      <SectionTabs
        label="Secciones de la configuración"
        tabs={[
          { href: '/configuracion/sucursales', label: 'Sucursales' },
          { href: '/configuracion/servicios', label: 'Servicios' },
          { href: '/configuracion/aviso-de-privacidad', label: 'Aviso de privacidad' },
        ]}
      />
      {children}
    </>
  );
}
