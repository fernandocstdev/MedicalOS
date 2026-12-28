import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { hasRole, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { PersonAvatar } from '@/components/person-avatar';
import { ProviderStatusChip } from '@/components/provider-status';
import { RowLink } from '@/components/row-link';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { doctorName, type ProviderListItem } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import { initialOf } from '@/lib/utils';

/** Médicos de la clínica, con el mismo diseño que la lista de pacientes. Sin buscador: los planes admiten pocos. */
export default async function ProvidersPage() {
  const [me, providers] = await Promise.all([getMe(), apiFetch<ProviderListItem[]>('/providers')]);
  const isAdmin = hasRole(me.user.role, PROVIDER_ADMIN_ROLES);

  return (
    <>
      <PageHeader
        title="Médicos"
        description={providers.length > 0 && `${providers.length} médico${providers.length === 1 ? '' : 's'}`}
        actions={isAdmin && <Button asChild><Link href="/agenda/medicos/nuevo"><PlusIcon /> Agregar médico</Link></Button>}
      />

      {providers.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-4 py-16 text-center text-sm">
          <p className="text-muted-foreground">Aún no hay médicos registrados.</p>
          {isAdmin && <Button asChild variant="outline"><Link href="/agenda/medicos/nuevo">Agregar el primero</Link></Button>}
        </div>
      ) : (
        // Directo sobre el panel; el margen negativo alinea el texto con el título y deja aire al resalte de la fila
        <div className="@container -mx-3">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-full pl-3 sm:w-2/5">Médico</TableHead>
                <TableHead className="max-sm:pr-3 max-sm:text-right">Estatus</TableHead>
                <TableHead className="hidden sm:table-cell">Especialidad</TableHead>
                <TableHead className="hidden pr-3 sm:table-cell">Consulta</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {providers.map((provider) => (
                <TableRow key={provider.id} className="border-border/60 hover:bg-transparent">
                  <TableCell className="relative min-w-40 pl-3 whitespace-normal wrap-anywhere">
                    <div className="flex items-center gap-3">
                      <PersonAvatar initials={initialOf(doctorName(provider))} className="size-10 text-sm" />
                      <div className="min-w-0 flex-1">
                        <RowLink href={`/agenda/medicos/${provider.id}`}>{doctorName(provider)}</RowLink>
                        <span className="mt-0.5 block text-xs text-muted-foreground sm:hidden">{provider.specialty}</span>
                        {/* Encima del enlace, para poder seleccionar y copiar la cédula */}
                        <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums"><span className="relative">Cédula {provider.licenseNumber}</span></span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="max-sm:pr-3 max-sm:text-right">
                    <ProviderStatusChip status={provider.status} />
                    <span className="mt-1 block text-xs text-muted-foreground tabular-nums sm:hidden">{provider.defaultDuration} min</span>
                  </TableCell>
                  <TableCell className="hidden min-w-32 whitespace-normal wrap-anywhere sm:table-cell">{provider.specialty}</TableCell>
                  <TableCell className="hidden pr-3 tabular-nums sm:table-cell">{provider.defaultDuration} min</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
