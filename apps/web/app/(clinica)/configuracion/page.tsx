import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { getMe } from '@/lib/session';
import BranchesPage from './(clinica-admin)/sucursales/page';
import AppearancePage from './apariencia/page';

/** La primera sección. En pantallas angostas solo se ve el menú (`SettingsPanel`). */
export default async function SettingsPage() {
  const me = await getMe();
  return hasRole(me.user.role, CLINIC_SETTINGS_ROLES) ? <BranchesPage /> : <AppearancePage />;
}
