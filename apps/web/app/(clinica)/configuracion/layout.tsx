import type { ReactNode } from 'react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import { SettingsPanel } from './settings-panel';

/** Cuántos hay en una lista. Es un dato de apoyo: si falla, el menú sale sin él. */
const countOf = (path: string) => apiFetch<unknown[]>(path).then((items) => items.length, () => null);

/**
 * Configuración: las secciones de la clínica son solo para administradores (las protege el layout de
 * `(clinica-admin)`); Apariencia es una preferencia personal y la ve cualquier rol.
 */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  const appearance = { href: '/configuracion/apariencia', label: 'Apariencia' };
  return (
    <SettingsPanel sections={!hasRole(me.user.role, CLINIC_SETTINGS_ROLES) ? [appearance] : [
      { href: '/configuracion/sucursales',          label: 'Sucursales',          count: countOf('/branches') },
      { href: '/configuracion/servicios',           label: 'Servicios',           count: countOf('/services') },
      { href: '/configuracion/usuarios',            label: 'Usuarios',            count: countOf('/users') },
      { href: '/configuracion/etiquetas',           label: 'Etiquetas',           count: countOf('/patient-tags') },
      { href: '/configuracion/formularios',         label: 'Formularios',         count: countOf('/forms') },
      { href: '/configuracion/documentos',          label: 'Documentos' },
      { href: '/configuracion/consentimientos',     label: 'Consentimientos',     count: countOf('/consent-templates') },
      { href: '/configuracion/recordatorios',       label: 'Recordatorios' },
      { href: '/configuracion/aviso-de-privacidad', label: 'Aviso de privacidad' },
      { href: '/configuracion/bitacora',            label: 'Bitácora' },
      { href: '/configuracion/plan',                label: 'Plan' },
      appearance,
    ]}>
      {children}
    </SettingsPanel>
  );
}
