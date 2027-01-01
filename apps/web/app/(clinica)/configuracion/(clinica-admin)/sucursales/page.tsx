import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { PLAN_LIMITS, type PlanType } from '@medicalos/types';
import { RowLink } from '@/components/row-link';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { apiFetch } from '@/lib/api-client';
import type { Branch } from '@/lib/branches';
import { getMe } from '@/lib/session';
import { InactiveChip, SettingsHeader, SettingsTable } from '../../settings-parts';

/** Sucursales de la clínica con sus consultorios. Las activas cuentan contra el plan. */
export default async function BranchesPage() {
  const [me, branches] = await Promise.all([getMe(), apiFetch<Branch[]>('/branches')]);
  const limit   = PLAN_LIMITS[me.tenant.plan as PlanType]?.maxBranches ?? Infinity;
  const atLimit = branches.filter((branch) => branch.isActive).length >= limit;

  return (
    <>
      <SettingsHeader
        title="Sucursales y consultorios"
        actions={atLimit
          ? <Button disabled><PlusIcon /> Agregar sucursal</Button>
          : <Button asChild><Link href="/configuracion/sucursales/nueva"><PlusIcon /> Agregar sucursal</Link></Button>}
      />

      <SettingsTable columns={[{ label: 'Sucursal', className: 'w-2/5' }, { label: 'Domicilio', className: 'max-sm:hidden' }, { label: 'Consultorios' }]}>
        {branches.map(({ id, name, address, isActive, rooms }) => (
          <TableRow key={id}>
            <TableCell className="relative">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <RowLink href={`/configuracion/sucursales/${id}`}>{name}</RowLink>
                {!isActive && <InactiveChip>Inactiva</InactiveChip>}
              </div>
              {address && <span className="block text-xs text-muted-foreground sm:hidden">{address}</span>}
            </TableCell>
            <TableCell className="max-sm:hidden">{address ?? <span className="text-muted-foreground">Sin domicilio</span>}</TableCell>
            <TableCell className="tabular-nums">{rooms.filter((room) => room.isActive).length}</TableCell>
          </TableRow>
        ))}
      </SettingsTable>

      {atLimit && (
        <p className="text-muted-foreground">
          Tu plan permite {limit} sucursal{limit === 1 ? '' : 'es'} activa{limit === 1 ? '' : 's'}. Para abrir otra,{' '}
          <Link href="/configuracion/plan" className="link">cambia de plan</Link> o desactiva una. Los consultorios no tienen límite.
        </p>
      )}
    </>
  );
}
