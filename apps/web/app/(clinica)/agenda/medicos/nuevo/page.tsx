import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { hasRole, PROVIDER_ADMIN_ROLES, PROVIDER_ELIGIBLE_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { StaffUser } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import { createProvider } from '../actions';
import { ProviderProfileForm } from '../provider-profile-form';

export default async function NewProviderPage() {
  const me = await getMe();
  if (!hasRole(me.user.role, PROVIDER_ADMIN_ROLES)) redirect('/agenda/medicos');

  const [staff, specialties] = await Promise.all([apiFetch<StaffUser[]>('/users'), apiFetch<{ name: string }[]>('/specialties')]);
  const users = staff
    .filter((user) => user.isActive && !user.providerId && hasRole(user.role, PROVIDER_ELIGIBLE_ROLES));

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/agenda/medicos"><ArrowLeftIcon /> Médicos</Link>
      </Button>
      <PageHeader title="Agregar médico" description="Después podrás definir su horario semanal." />
      <Card>
        <CardContent>
          {users.length === 0 ? (
            <p className="py-4 text-center text-muted-foreground">
              Todas las cuentas de médico ya tienen perfil. Para agregar a otro médico, primero invítalo en{' '}
              <Link href="/configuracion/usuarios/nuevo" className="text-primary hover:underline">Configuración → Usuarios</Link>.
            </p>
          ) : (
            <ProviderProfileForm action={createProvider} users={users} cancelHref="/agenda/medicos" specialties={specialties.map(({ name }) => name)} />
          )}
        </CardContent>
      </Card>
    </>
  );
}
