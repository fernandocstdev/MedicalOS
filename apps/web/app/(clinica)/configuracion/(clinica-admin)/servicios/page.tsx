import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { doctorName, type Provider } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { formatDuration, formatPrice, type Service } from '@/lib/services';
import { cn } from '@/lib/utils';

/** Catálogo de servicios y tipos de consulta, con su duración, precio y médicos. */
export default async function ServicesPage() {
  const [services, providers] = await Promise.all([apiFetch<Service[]>('/services'), apiFetch<Provider[]>('/providers')]);
  const names = (ids: string[]) => {
    const list = ids.flatMap((id) => {
      const provider = providers.find((item) => item.id === id);
      return provider ? [doctorName(provider)] : [];
    });
    return list.length > 0 ? list.join(', ') : 'Ningún médico';
  };

  return (
    <>
      <PageHeader
        title="Servicios"
        description="Tipos de consulta y tratamientos. Al agendar con un servicio, la cita dura lo que dura el servicio."
        actions={<Button asChild><Link href="/configuracion/servicios/nuevo"><PlusIcon /> Nuevo servicio</Link></Button>}
      />

      {services.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Sin servicios. Mientras no haya, las citas duran lo que dura la consulta estándar de cada médico.
          </CardContent>
        </Card>
      ) : (
        <Card className="py-0 [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Servicio</TableHead>
                <TableHead className="text-right">Duración</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                <TableHead className="hidden md:table-cell">Médicos</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((service) => (
                <TableRow key={service.id} className={cn(!service.isActive && 'text-muted-foreground')}>
                  <TableCell>
                    <Link href={`/configuracion/servicios/${service.id}`} className="font-medium hover:underline">{service.name}</Link>
                    {!service.isActive && <span className="ml-2 rounded-md bg-muted px-2 py-0.5 text-xs">Inactivo</span>}
                    <div className="text-xs text-muted-foreground md:hidden">{names(service.providerIds)}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatDuration(service.durationMinutes)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPrice(service.price)}</TableCell>
                  <TableCell className="hidden max-w-xs truncate text-muted-foreground md:table-cell">{names(service.providerIds)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
