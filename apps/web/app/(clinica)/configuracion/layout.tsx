import type { ReactNode } from 'react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { SectionTabs } from '@/components/section-tabs';
import { getMe } from '@/lib/session';

/**
 * Configuración: las pestañas de la clínica son solo para administradores (las protege el layout de
 * `(clinica-admin)`); Apariencia es una preferencia personal y la ve cualquier rol.
 */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  const isAdmin = hasRole(me.user.role, CLINIC_SETTINGS_ROLES);
  return (
    <>
      <SectionTabs
        label="Secciones de la configuración"
        tabs={[
          ...(isAdmin
            ? [
                { href: '/configuracion/sucursales', label: 'Sucursales' },
                { href: '/configuracion/servicios', label: 'Servicios' },
                { href: '/configuracion/usuarios', label: 'Usuarios' },
                { href: '/configuracion/etiquetas', label: 'Etiquetas' },
                { href: '/configuracion/formularios', label: 'Formularios' },
                { href: '/configuracion/documentos', label: 'Documentos' },
                { href: '/configuracion/consentimientos', label: 'Consentimientos' },
                { href: '/configuracion/recordatorios', label: 'Recordatorios' },
                { href: '/configuracion/aviso-de-privacidad', label: 'Aviso de privacidad' },
                { href: '/configuracion/bitacora', label: 'Bitácora' },
                { href: '/configuracion/plan', label: 'Plan' },
              ]
            : []),
          { href: '/configuracion/apariencia', label: 'Apariencia' },
        ]}
      />
      {children}
    </>
  );
}
