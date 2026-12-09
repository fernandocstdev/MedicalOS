import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';
import type { Branch } from '@/lib/branches';
import { updateBranch } from '../actions';
import { BranchForm } from '../branch-form';
import { BranchStatus } from './branch-status';
import { Rooms } from './rooms';

export default async function BranchPage(props: PageProps<'/configuracion/sucursales/[id]'>) {
  const { id } = await props.params;
  const branches = await apiFetch<Branch[]>('/branches');
  const branch = branches.find((item) => item.id === id);
  if (!branch) notFound();

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/configuracion/sucursales"><ArrowLeftIcon /> Sucursales</Link>
      </Button>
      <PageHeader
        title={branch.name}
        description={branch.isActive ? 'Sucursal activa' : 'Sucursal inactiva: no se puede usar en horarios nuevos.'}
      />

      <div className="flex flex-col gap-6">
        <BranchForm
          action={updateBranch.bind(null, branch.id)}
          initial={{ name: branch.name, address: branch.address ?? '', phone: branch.phone ?? '' }}
          submitLabel="Guardar cambios"
        />

        <Card>
          <CardHeader>
            <CardTitle>Consultorios</CardTitle>
            <CardDescription>
              Al armar el horario de cada médico eliges el consultorio de cada turno; dos médicos no pueden ocupar
              el mismo consultorio a la misma hora.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Rooms branchId={branch.id} rooms={branch.rooms} />
          </CardContent>
        </Card>

        <BranchStatus id={branch.id} name={branch.name} isActive={branch.isActive} />
      </div>
    </div>
  );
}
