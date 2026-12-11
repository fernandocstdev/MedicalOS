import Link from 'next/link';
import { hasRole, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { doctorName, type Provider } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';

export default async function ProvidersPage() {
  const [me, providers] = await Promise.all([getMe(), apiFetch<Provider[]>('/providers')]);
  const isAdmin = hasRole(me.user.role, PROVIDER_ADMIN_ROLES);

  return (
    <>
      <PageHeader
        title="Médicos"
        description="Perfil, horario semanal y bloqueos de cada médico."
        actions={isAdmin && <Button asChild><Link href="/agenda/medicos/nuevo">Agregar médico</Link></Button>}
      />
      <Card className="py-0">
        {providers.length === 0 ? (
          <p className="px-4 py-12 text-center text-muted-foreground">Aún no hay médicos registrados.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Médico</TableHead>
                <TableHead>Especialidad</TableHead>
                <TableHead className="hidden sm:table-cell">Cédula</TableHead>
                <TableHead className="pr-4">Consulta</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {providers.map((provider) => (
                <TableRow key={provider.id}>
                  <TableCell className="min-w-40 pl-4 whitespace-normal">
                    <Link href={`/agenda/medicos/${provider.id}`} className="font-medium text-primary hover:underline">
                      {doctorName(provider)}
                    </Link>
                  </TableCell>
                  <TableCell className="min-w-32 whitespace-normal">{provider.specialty}</TableCell>
                  <TableCell className="hidden sm:table-cell tabular-nums">{provider.licenseNumber}</TableCell>
                  <TableCell className="pr-4">{provider.defaultDuration} min</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
