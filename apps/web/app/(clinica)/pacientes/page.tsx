import { ChevronDownIcon, SearchIcon } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { hasRole, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { listPatientsQuerySchema } from '@medicalos/validations';
import { PageHeader } from '@/components/page-header';
import { TagChip } from '@/components/tag-chip';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { localDateOf } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { ageText, formatDate, formatPhone, formatRecordNumber, SEX_LABELS, type PatientPage, type PatientTag, type Sex } from '@/lib/patients';
import { getMe } from '@/lib/session';

const PAGE_SIZE = 20;
const FILTERS = ['tagId', 'sex', 'registeredFrom', 'registeredTo'] as const;

export default async function PatientsPage(props: PageProps<'/pacientes'>) {
  const params = await props.searchParams;
  const text = (name: string) => (typeof params[name] === 'string' ? params[name].trim() : '');
  const q    = text('q').slice(0, 100);
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const me   = await getMe();
  // El contador ve la lista, pero no abre fichas ni registra pacientes
  const canOpenRecords = hasRole(me.user.role, PATIENT_RECORD_ROLES);

  const values  = Object.fromEntries(FILTERS.map((name) => [name, text(name)])) as Record<typeof FILTERS[number], string>;
  const entered = Object.fromEntries(Object.entries(values).filter(([, value]) => value));
  // Un filtro inválido (fechas invertidas, enlace viejo) se avisa y no se aplica
  const check   = listPatientsQuerySchema.safeParse(entered);
  const filters = check.success ? entered : {};
  const filterError = check.success ? null : check.error.issues[0]?.message;
  const filterCount = Object.keys(entered).length;

  const search = new URLSearchParams({ ...(q ? { q } : {}), ...filters });
  const [data, tags] = await Promise.all([
    apiFetch<PatientPage>(`/patients?${new URLSearchParams([...search, ['page', String(page)], ['pageSize', String(PAGE_SIZE)]])}`),
    canOpenRecords ? apiFetch<PatientTag[]>('/patient-tags') : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const pageHref = (target: number) => `/pacientes?${new URLSearchParams([...search, ['page', String(target)]])}`;

  return (
    <>
      <PageHeader
        title="Pacientes"
        actions={canOpenRecords && <Button asChild><Link href="/pacientes/nuevo">Registrar paciente</Link></Button>}
      />

      {/* key: al quitar los filtros los campos vuelven a su valor inicial */}
      <Form key={JSON.stringify([q, values])} action="/pacientes" role="search" className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder="Buscar por nombre, teléfono, CURP o número de expediente" aria-label="Buscar pacientes" className="pl-8" />
        </div>
        <Button type="submit" variant="outline">Buscar</Button>
        <details open={filterCount > 0} className="group w-full">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-lg py-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            Filtros{filterCount > 0 && ` (${filterCount})`}
            <ChevronDownIcon aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-180" strokeWidth={1.75} />
          </summary>
          <div className="mt-2 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tags.length > 0 && (
              <Field>
                <FieldLabel htmlFor="tagId">Etiqueta</FieldLabel>
                <NativeSelect id="tagId" name="tagId" defaultValue={values.tagId} className="w-full">
                  <NativeSelectOption value="">Todas</NativeSelectOption>
                  {tags.map((tag) => <NativeSelectOption key={tag.id} value={tag.id}>{tag.name}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="sex">Sexo</FieldLabel>
              <NativeSelect id="sex" name="sex" defaultValue={values.sex} className="w-full">
                <NativeSelectOption value="">Todos</NativeSelectOption>
                {(Object.keys(SEX_LABELS) as Sex[]).map((sex) => <NativeSelectOption key={sex} value={sex}>{SEX_LABELS[sex]}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="registeredFrom">Registrado desde</FieldLabel>
              <Input id="registeredFrom" name="registeredFrom" type="date" defaultValue={values.registeredFrom} />
            </Field>
            <Field>
              <FieldLabel htmlFor="registeredTo">Registrado hasta</FieldLabel>
              <Input id="registeredTo" name="registeredTo" type="date" defaultValue={values.registeredTo} />
            </Field>
          </div>
          {filterError && <FieldError className="mt-2">{filterError}. Los filtros no se aplicaron.</FieldError>}
          <div className="mt-3 flex gap-2">
            <Button type="submit" variant="outline" size="sm">Aplicar filtros</Button>
            {filterCount > 0 && (
              <Button asChild variant="ghost" size="sm"><Link href={q ? `/pacientes?${new URLSearchParams({ q })}` : '/pacientes'}>Quitar filtros</Link></Button>
            )}
          </div>
        </details>
      </Form>

      <Card className="py-0">
        {data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p className="text-muted-foreground">
              {search.size === 0 ? 'Aún no hay pacientes registrados.'
                : Object.keys(filters).length > 0 ? 'Ningún paciente cumple con esta búsqueda y sus filtros.'
                : `No encontramos pacientes para “${q}”.`}
            </p>
            {search.size === 0 && canOpenRecords && <Button asChild><Link href="/pacientes/nuevo">Registrar el primero</Link></Button>}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Paciente</TableHead>
                <TableHead>Edad</TableHead>
                <TableHead className="hidden sm:table-cell">Sexo</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead className="hidden pr-4 lg:table-cell">Registrado</TableHead>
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
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                      {formatRecordNumber(patient.recordNumber)}
                      {patient.tags.map((tag) => <TagChip key={tag.id} name={tag.name} />)}
                    </span>
                  </TableCell>
                  <TableCell>{ageText(patient.dateOfBirth)}</TableCell>
                  <TableCell className="hidden sm:table-cell">{SEX_LABELS[patient.sex]}</TableCell>
                  <TableCell className="tabular-nums">{formatPhone(patient.phone)}</TableCell>
                  <TableCell className="hidden pr-4 lg:table-cell">{formatDate(localDateOf(patient.createdAt, me.tenant.timezone))}</TableCell>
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
