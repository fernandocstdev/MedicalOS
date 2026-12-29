import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { ROLE_LABELS } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import type { StaffMember } from '@/lib/users';
import { StaffStatusChip } from './staff-status-chip';

/** Personal de la clínica: quién tiene acceso y con qué rol. */
export default async function UsersPage() {
  const [users, me] = await Promise.all([apiFetch<StaffMember[]>('/users'), getMe()]);

  return (
    <>
      <PageHeader
        title="Usuarios"
        description="Quién del equipo entra a MedicalOS y con qué rol. Cada persona usa su propia cuenta."
        actions={<Button asChild><Link href="/configuracion/usuarios/nuevo"><PlusIcon /> Invitar</Link></Button>}
      />
      <Card className="py-0 [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead className="hidden md:table-cell">Correo</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <Link href={`/configuracion/usuarios/${user.id}`} className="font-medium hover:underline">
                    {user.firstName} {user.lastName}
                  </Link>
                  {user.id === me.user.id && <span className="ml-1.5 text-xs text-muted-foreground">(tú)</span>}
                  <span className="block text-xs text-muted-foreground md:hidden">{user.email}</span>
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{user.email}</TableCell>
                <TableCell>{ROLE_LABELS[user.role]}</TableCell>
                <TableCell><StaffStatusChip status={user.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
