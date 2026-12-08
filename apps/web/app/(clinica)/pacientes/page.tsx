import { SearchIcon } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { hasRole, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { apiFetch } from '@/lib/api-client';
import { ageFrom, formatPhone, SEX_LABELS, type PatientPage } from '@/lib/patients';
import { getMe } from '@/lib/session';

const PAGE_SIZE = 20;

export default async function PatientsPage(props: PageProps<'/pacientes'>) {
  const params = await props.searchParams;
  const q    = typeof params.q === 'string' ? params.q.trim() : '';
  const page = Math.max(1, Number(params.page) || 1);

  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (q) query.set('q', q);
  const [data, me] = await Promise.all([apiFetch<PatientPage>(`/patients?${query}`), getMe()]);
  // El contador ve la lista, pero no abre fichas ni registra pacientes
  const canOpenRecords = hasRole(me.user.role, PATIENT_RECORD_ROLES);

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const pageHref = (target: number) => `/pacientes?${new URLSearchParams({ ...(q ? { q } : {}), page: String(target) })}`;

  return (
    <>
      <PageHeader
        title="Pacientes"
        actions={canOpenRecords && <Button asChild><Link href="/pacientes/nuevo">Registrar paciente</Link></Button>}
      />

      <Form action="/pacientes" role="search" className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder="Buscar por nombre, apellido, teléfono o CURP" aria-label="Buscar pacientes" className="pl-8" />
        </div>
        <Button type="submit" variant="outline">Buscar</Button>
      </Form>

      <Card className="py-0">
        {data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p className="text-muted-foreground">
              {q ? `No encontramos pacientes para “${q}”.` : 'Aún no hay pacientes registrados.'}
            </p>
            {!q && canOpenRecords && <Button asChild><Link href="/pacientes/nuevo">Registrar el primero</Link></Button>}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Paciente</TableHead>
                <TableHead>Edad</TableHead>
                <TableHead className="hidden sm:table-cell">Sexo</TableHead>
                <TableHead className="pr-4">Teléfono</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((patient) => (
                <TableRow key={patient.id}>
                  <TableCell className="pl-4">
                    {canOpenRecords ? (
                      <Link href={`/pacientes/${patient.id}`} className="font-medium text-primary hover:underline">
                        {patient.lastName}, {patient.firstName}
                      </Link>
                    ) : (
                      <span className="font-medium">{patient.lastName}, {patient.firstName}</span>
                    )}
                  </TableCell>
                  <TableCell>{ageFrom(patient.dateOfBirth)} años</TableCell>
                  <TableCell className="hidden sm:table-cell">{SEX_LABELS[patient.sex]}</TableCell>
                  <TableCell className="pr-4">{formatPhone(patient.phone)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {data.total > 0 && (
        <nav aria-label="Paginación" className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground">
            {data.total} paciente{data.total === 1 ? '' : 's'} · página {page} de {totalPages}
          </span>
          <span className="flex gap-2">
            {page > 1 && <Button asChild variant="outline" size="sm"><Link href={pageHref(page - 1)}>Anterior</Link></Button>}
            {page < totalPages && <Button asChild variant="outline" size="sm"><Link href={pageHref(page + 1)}>Siguiente</Link></Button>}
          </span>
        </nav>
      )}
    </>
  );
}
