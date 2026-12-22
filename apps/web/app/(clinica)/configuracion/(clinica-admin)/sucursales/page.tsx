import { MapPinIcon, PhoneIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { PLAN_LIMITS, type PlanType } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';
import type { Branch } from '@/lib/branches';
import { formatPhone } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';

/** Sucursales de la clínica con sus consultorios. Las activas cuentan contra el plan. */
export default async function BranchesPage() {
  const [me, branches] = await Promise.all([getMe(), apiFetch<Branch[]>('/branches')]);
  const limit  = PLAN_LIMITS[me.tenant.plan as PlanType]?.maxBranches ?? Infinity;
  const active = branches.filter((branch) => branch.isActive).length;
  const atLimit = active >= limit;

  return (
    <>
      <PageHeader
        title="Sucursales y consultorios"
        description={
          Number.isFinite(limit)
            ? `${active} de ${limit} sucursal${limit === 1 ? '' : 'es'} activa${limit === 1 ? '' : 's'} en tu plan.`
            : 'Cada turno del horario de un médico se asigna a una sucursal y, si quieres, a un consultorio.'
        }
        actions={atLimit
          ? <Button disabled><PlusIcon /> Nueva sucursal</Button>
          : <Button asChild><Link href="/configuracion/sucursales/nueva"><PlusIcon /> Nueva sucursal</Link></Button>}
      />

      {atLimit && (
        <p className="-mt-3 mb-4 text-sm text-muted-foreground">
          Tu plan permite {limit} sucursal{limit === 1 ? '' : 'es'} activa{limit === 1 ? '' : 's'}. Para abrir otra,{' '}
          <Link href="/configuracion/plan" className="underline underline-offset-4">cambia de plan</Link> o desactiva una. Los consultorios no tienen límite.
        </p>
      )}

      <ul className="grid gap-4 md:grid-cols-2">
        {branches.map((branch) => {
          const rooms = branch.rooms.filter((room) => room.isActive);
          return (
            <li key={branch.id}>
              <Link href={`/configuracion/sucursales/${branch.id}`} className="block h-full rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                <Card className={cn('h-full transition-colors hover:bg-muted', !branch.isActive && 'opacity-70')}>
                  <CardContent className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{branch.name}</span>
                      {!branch.isActive && <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">Inactiva</span>}
                    </div>
                    {branch.address && (
                      <p className="flex gap-1.5 text-sm text-muted-foreground"><MapPinIcon aria-hidden className="mt-0.5 size-4 shrink-0" />{branch.address}</p>
                    )}
                    {branch.phone && (
                      <p className="flex gap-1.5 text-sm text-muted-foreground tabular-nums"><PhoneIcon aria-hidden className="mt-0.5 size-4 shrink-0" />{formatPhone(branch.phone)}</p>
                    )}
                    <p className="text-sm">
                      {rooms.length === 0
                        ? <span className="text-muted-foreground">Sin consultorios registrados</span>
                        : `${rooms.length} consultorio${rooms.length === 1 ? '' : 's'}: ${rooms.map((room) => room.name).join(', ')}`}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
