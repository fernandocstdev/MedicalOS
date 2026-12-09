import { redirect } from 'next/navigation';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { getMe } from '@/lib/session';

export default async function SettingsPage() {
  const me = await getMe();
  redirect(hasRole(me.user.role, CLINIC_SETTINGS_ROLES) ? '/configuracion/sucursales' : '/configuracion/apariencia');
}
