import { notFound } from 'next/navigation';
import { apiFetch } from '@/lib/api-client';
import type { Branch } from '@/lib/branches';
import { InactiveChip, SettingsHeader } from '../../../settings-parts';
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
    <>
      <SettingsHeader
        back={{ href: '/configuracion/sucursales', label: 'Sucursales' }}
        title={branch.name}
        description={!branch.isActive && 'No se puede usar en horarios nuevos.'}
        actions={!branch.isActive && <InactiveChip>Inactiva</InactiveChip>}
      />
      <BranchForm
        action={updateBranch.bind(null, branch.id)}
        initial={{ name: branch.name, address: branch.address ?? '', phone: branch.phone ?? '' }}
        submitLabel="Guardar cambios"
      />
      <Rooms branchId={branch.id} rooms={branch.rooms} />
      <BranchStatus id={branch.id} name={branch.name} isActive={branch.isActive} />
    </>
  );
}
