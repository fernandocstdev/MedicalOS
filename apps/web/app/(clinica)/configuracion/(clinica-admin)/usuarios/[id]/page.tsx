import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ROLE_LABELS } from '@medicalos/types';
import { formatDateTime } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import type { StaffMember } from '@/lib/users';
import { SettingsHeader } from '../../../settings-parts';
import { updateUser } from '../actions';
import { StaffStatusChip } from '../staff-status-chip';
import { UserForm } from '../user-form';
import { InvitationActions, UserStatus } from './user-actions';

async function loadUser(id: string): Promise<StaffMember> {
  try {
    return await apiFetch<StaffMember>(`/users/${id}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}

export default async function UserPage(props: PageProps<'/configuracion/usuarios/[id]'>) {
  const { id } = await props.params;
  const [user, me] = await Promise.all([loadUser(id), getMe()]);
  const isSelf = user.id === me.user.id;
  const initial = { firstName: user.firstName, lastName: user.lastName, email: user.email, role: user.role };

  return (
    <>
      <SettingsHeader
        back={{ href: '/configuracion/usuarios', label: 'Usuarios' }}
        title={`${user.firstName} ${user.lastName}`}
        description={user.email}
        actions={<StaffStatusChip status={user.status} />}
      />
      <UserForm
        action={updateUser.bind(null, user.id, initial)}
        initial={initial}
        submitLabel="Guardar cambios"
        withEmail={false}
        roleLocked={isSelf ? ROLE_LABELS[user.role] : undefined}
      />
      {user.providerId && (
        <p className="text-muted-foreground">
          Tiene perfil de médico. Su horario y especialidad se editan en{' '}
          <Link href={`/agenda/medicos/${user.providerId}`} className="link">Agenda → Médicos</Link>.
        </p>
      )}
      {user.status === 'INVITED' ? (
        <InvitationActions id={user.id} sentAt={user.invitedAt ? formatDateTime(user.invitedAt, me.tenant.timezone) : null} />
      ) : !isSelf && (
        <UserStatus id={user.id} name={`${user.firstName} ${user.lastName}`} isActive={user.isActive} />
      )}
    </>
  );
}
