import Link from 'next/link';
import { redirect } from 'next/navigation';
import { hasRole, PROVIDER_ADMIN_ROLES, PROVIDER_ELIGIBLE_ROLES } from '@medicalos/types';
import type { SpecialtyOption, StaffUser } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import { createProvider } from '../../actions';
import { ProviderProfileForm } from '../../provider-profile-form';

/** Alta de un médico, junto a la lista. */
export default async function NewProviderPage() {
  const me = await getMe();
  if (!hasRole(me.user.role, PROVIDER_ADMIN_ROLES)) redirect('/agenda/medicos');

  const [staff, specialties] = await Promise.all([apiFetch<StaffUser[]>('/users'), apiFetch<SpecialtyOption[]>('/specialties')]);
  const users = staff
    .filter((user) => user.isActive && !user.providerId && hasRole(user.role, PROVIDER_ELIGIBLE_ROLES));
  const invite = <Link href="/configuracion/usuarios/nuevo" className="link">Configuración → Usuarios</Link>;

  return (
    <section className="flex flex-col gap-5.5">
      <header>
        <h2 className="text-2xl font-semibold tracking-[-0.02em]">Agregar médico</h2>
        {users.length > 0 && <p className="text-muted-foreground">Al guardar podrás definir su horario.</p>}
      </header>
      {users.length === 0 ? (
        <p className="text-muted-foreground">Todas las cuentas de médico ya tienen perfil. Para agregar a otro médico, primero invítalo en {invite}.</p>
      ) : (
        <ProviderProfileForm action={createProvider} users={users} cancelHref="/agenda/medicos" specialties={specialties}
          usersHint={<>La persona que dará consulta. Si no aparece, primero invítala en {invite}.</>} />
      )}
    </section>
  );
}
