import 'server-only';
import { redirect } from 'next/navigation';
import { ARCO_ROLES, hasRole } from '@medicalos/types';
import { todayIn } from './agenda';
import { getMe } from './session';

/** Las solicitudes ARCO solo las gestiona el administrador: los demás roles vuelven al inicio. */
export async function requireArcoAdmin() {
  const me = await getMe();
  if (!hasRole(me.user.role, ARCO_ROLES)) redirect('/');
  return { me, timeZone: me.tenant.timezone, today: todayIn(me.tenant.timezone) };
}
