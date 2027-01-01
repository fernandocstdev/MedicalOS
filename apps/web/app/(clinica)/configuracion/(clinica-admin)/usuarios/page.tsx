import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { ROLE_LABELS } from '@medicalos/types';
import { PersonAvatar } from '@/components/person-avatar';
import { RowLink } from '@/components/row-link';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { initials } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import type { StaffMember } from '@/lib/users';
import { SettingsHeader, SettingsTable } from '../../settings-parts';
import { StaffStatusChip } from './staff-status-chip';

/** Personal de la clínica: quién tiene acceso y con qué rol. */
export default async function UsersPage() {
  const [users, me] = await Promise.all([apiFetch<StaffMember[]>('/users'), getMe()]);

  return (
    <>
      <SettingsHeader
        title="Usuarios"
        description="Quién del equipo entra a MedicalOS y con qué rol."
        actions={<Button asChild><Link href="/configuracion/usuarios/nuevo"><PlusIcon /> Invitar</Link></Button>}
      />
      <SettingsTable columns={[{ label: 'Nombre', className: 'w-1/2' }, { label: 'Rol', className: 'max-sm:hidden' }, { label: 'Estado', className: 'max-sm:text-right' }]}>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell className="relative">
              <div className="flex items-center gap-2.5">
                <PersonAvatar initials={initials(user)} className="size-7.5 text-[11px]" />
                <div className="min-w-0 flex-1">
                  <RowLink href={`/configuracion/usuarios/${user.id}`}>{user.firstName} {user.lastName}</RowLink>
                  {user.id === me.user.id && <span className="text-xs text-muted-foreground"> (tú)</span>}
                  <span className="block text-xs text-muted-foreground"><span className="relative">{user.email}</span></span>
                  <span className="block text-xs text-muted-foreground sm:hidden">{ROLE_LABELS[user.role]}</span>
                </div>
              </div>
            </TableCell>
            <TableCell className="max-sm:hidden">{ROLE_LABELS[user.role]}</TableCell>
            <TableCell className="max-sm:text-right"><StaffStatusChip status={user.status} /></TableCell>
          </TableRow>
        ))}
      </SettingsTable>
    </>
  );
}
