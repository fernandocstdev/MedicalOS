import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { RowLink } from '@/components/row-link';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { apiFetch } from '@/lib/api-client';
import { formatDuration, formatPrice, type Service } from '@/lib/services';
import { InactiveChip, SettingsHeader, SettingsTable } from '../../settings-parts';

/** Catálogo de servicios y tipos de consulta, con su duración, precio y cuántos médicos los ofrecen. */
export default async function ServicesPage() {
  const services = await apiFetch<Service[]>('/services');

  return (
    <>
      <SettingsHeader
        title="Servicios"
        description="Al agendar con un servicio, la cita dura lo que dura el servicio."
        actions={<Button asChild><Link href="/configuracion/servicios/nuevo"><PlusIcon /> Agregar servicio</Link></Button>}
      />

      {services.length === 0 ? (
        <p className="text-muted-foreground">Aún no hay servicios. Mientras no haya, las citas duran lo que dura la consulta estándar de cada médico.</p>
      ) : (
        <SettingsTable columns={[{ label: 'Servicio', className: 'w-2/5' }, { label: 'Duración' }, { label: 'Precio' }, { label: 'Médicos', className: 'max-sm:hidden' }]}>
          {services.map(({ id, name, isActive, durationMinutes, price, providerIds }) => (
            <TableRow key={id}>
              <TableCell className="relative">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <RowLink href={`/configuracion/servicios/${id}`}>{name}</RowLink>
                  {!isActive && <InactiveChip>Inactivo</InactiveChip>}
                </div>
              </TableCell>
              <TableCell className="tabular-nums">{formatDuration(durationMinutes)}</TableCell>
              <TableCell className="tabular-nums">{formatPrice(price).replace(/\.00$/, '')}</TableCell>
              <TableCell className="tabular-nums max-sm:hidden">{providerIds.length}</TableCell>
            </TableRow>
          ))}
        </SettingsTable>
      )}
    </>
  );
}
