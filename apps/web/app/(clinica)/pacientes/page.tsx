import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { hasRole, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { listPatientsQuerySchema } from '@medicalos/validations';
import { PageHeader } from '@/components/page-header';
import { PatientAvatar } from '@/components/patient-avatar';
import { PatientStatusChip } from '@/components/patient-status';
import { TagChip } from '@/components/tag-chip';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { localDateOf } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { ageText, formatDate, formatPhone, formatRecordNumber, patientInitial, SEX_LABELS, type PatientPage, type PatientTag, type Sex } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { PatientSearch, type PatientFilters } from './patient-search';

const PAGE_SIZE = 20;

export default async function PatientsPage(props: PageProps<'/pacientes'>) {
  const params = await props.searchParams;
  const text = (name: string) => (typeof params[name] === 'string' ? params[name].trim() : '');
  const q    = text('q').slice(0, 100);
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const me   = await getMe();
  // El contador ve la lista, pero no abre fichas, no ve etiquetas ni registra pacientes
  const canOpenRecords = hasRole(me.user.role, PATIENT_RECORD_ROLES);

  const values: PatientFilters = {
    tagId: canOpenRecords ? text('tagId') : '', sex: text('sex'), registeredFrom: text('registeredFrom'), registeredTo: text('registeredTo'),
  };
  const entered = Object.fromEntries(Object.entries(values).filter(([, value]) => value)) as Partial<PatientFilters>;
  // Un filtro inválido (fechas invertidas, enlace viejo) se avisa y no se aplica
  const check   = listPatientsQuerySchema.safeParse(entered);
  const filters = check.success ? entered : {};
  const filterError = check.success ? null : check.error.issues[0]?.message;

  const search = new URLSearchParams({ ...(q ? { q } : {}), ...filters });
  const [data, tags] = await Promise.all([
    apiFetch<PatientPage>(`/patients?${new URLSearchParams([...search, ['page', String(page)], ['pageSize', String(PAGE_SIZE)]])}`),
    canOpenRecords ? apiFetch<PatientTag[]>('/patient-tags') : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const pageHref = (target: number) => `/pacientes?${new URLSearchParams([...search, ['page', String(target)]])}`;
  // Una página que ya no existe (se dio de baja a alguien, enlace viejo) lleva a la última
  if (page > totalPages) redirect(pageHref(totalPages));

  const without = (names: string[]) => {
    const next = new URLSearchParams([...search].filter(([name]) => !names.includes(name)));
    return next.size > 0 ? `/pacientes?${next}` : '/pacientes';
  };
  const filterLabels: Record<keyof PatientFilters, (value: string) => string> = {
    tagId:          (value) => tags.find((tag) => tag.id === value)?.name ?? 'Etiqueta eliminada',
    sex:            (value) => SEX_LABELS[value as Sex],
    registeredFrom: (value) => `Desde ${formatDate(value)}`,
    registeredTo:   (value) => `Hasta ${formatDate(value)}`,
  };
  const applied = Object.entries(filters) as [keyof PatientFilters, string][];
  const count   = data.total.toLocaleString('es-MX');

  return (
    <>
      <PageHeader
        title="Pacientes"
        description={search.size > 0 ? `${count} resultado${data.total === 1 ? '' : 's'}` : data.total > 0 && `${count} paciente${data.total === 1 ? '' : 's'}`}
        actions={canOpenRecords && <Button asChild><Link href="/pacientes/nuevo"><PlusIcon /> Registrar paciente</Link></Button>}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {/* key: al quitar los filtros los campos vuelven a su valor inicial */}
        <PatientSearch key={JSON.stringify([q, values])} q={q} filters={values} applied={applied.length} tags={tags} />
        {(applied.length > 0 || filterError) && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {applied.map(([name, value]) => (
              <Link key={name} href={without([name])} aria-label={`Quitar filtro: ${filterLabels[name](value)}`}
                className="flex h-8 max-w-full items-center gap-1.5 rounded-lg bg-secondary pr-2 pl-3 text-[13px] font-medium text-accent-foreground transition-opacity duration-150 outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring">
                <span className="truncate">{filterLabels[name](value)}</span>
                <XIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />
              </Link>
            ))}
            <Button asChild variant="ghost" size="sm"><Link href={without(Object.keys(values))}>Quitar filtros</Link></Button>
          </div>
        )}
        {filterError && <FieldError className="w-full">{filterError}. Los filtros no se aplicaron.</FieldError>}
      </div>

      {data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-4 py-16 text-center text-sm">
          <p className="text-muted-foreground wrap-anywhere">
            {search.size === 0 ? 'Aún no hay pacientes registrados.'
              : applied.length > 0 ? 'Ningún paciente cumple con esta búsqueda y sus filtros.'
              : `No encontramos pacientes para “${q}”.`}
          </p>
          {search.size === 0 && canOpenRecords && <Button asChild variant="outline"><Link href="/pacientes/nuevo">Registrar el primero</Link></Button>}
        </div>
      ) : (
        // Directo sobre el panel; el margen negativo alinea el texto con el título y deja aire al resalte de la fila
        <div className="@container -mx-3">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-full pl-3 sm:w-2/5">Paciente</TableHead>
                {canOpenRecords && <TableHead className="max-sm:pr-3 max-sm:text-right">Estatus</TableHead>}
                <TableHead className="hidden sm:table-cell">Edad</TableHead>
                <TableHead className="hidden md:table-cell">Sexo</TableHead>
                <TableHead className={canOpenRecords ? 'hidden sm:table-cell' : undefined}>Teléfono</TableHead>
                <TableHead className="hidden pr-3 lg:table-cell">Registrado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((patient) => (
                <TableRow key={patient.id} className="border-border/60 hover:bg-transparent">
                  <TableCell className="relative min-w-40 pl-3 whitespace-normal wrap-anywhere">
                    <div className="flex items-center gap-3">
                      <PatientAvatar photoUrl={patient.photoUrl} initials={patientInitial(patient)} className="size-10 bg-muted text-sm text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        {canOpenRecords ? (
                          // El enlace cubre toda la fila: 100cqw es el ancho de la tabla
                          <Link href={`/pacientes/${patient.id}`}
                            className="font-medium outline-none after:absolute after:inset-y-0 after:left-0 after:w-[100cqw] after:rounded-lg after:transition-colors after:duration-150 hover:after:bg-foreground/4 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                            {patient.lastName}, {patient.firstName}
                          </Link>
                        ) : (
                          <span className="font-medium">{patient.lastName}, {patient.firstName}</span>
                        )}
                        {/* contain: una etiqueta larga se recorta en vez de ensanchar la columna */}
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular-nums contain-inline-size">
                          <span>{formatRecordNumber(patient.recordNumber)}<span className="sm:hidden"> · {ageText(patient.dateOfBirth)}</span></span>
                          {patient.tags.map((tag) => <TagChip key={tag.id} name={tag.name} />)}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  {canOpenRecords && (
                    <TableCell className="max-sm:pr-3 max-sm:text-right">
                      {patient.status && <PatientStatusChip status={patient.status} />}
                      <span className="mt-1 block text-xs text-muted-foreground tabular-nums sm:hidden"><span className="relative">{formatPhone(patient.phone)}</span></span>
                    </TableCell>
                  )}
                  <TableCell className="hidden sm:table-cell">{ageText(patient.dateOfBirth)}</TableCell>
                  <TableCell className="hidden md:table-cell">{SEX_LABELS[patient.sex]}</TableCell>
                  {/* Encima del enlace, para poder seleccionar y copiar el número */}
                  <TableCell className={cn('tabular-nums', canOpenRecords && 'hidden sm:table-cell')}><span className="relative">{formatPhone(patient.phone)}</span></TableCell>
                  <TableCell className="hidden pr-3 text-muted-foreground lg:table-cell">{formatDate(localDateOf(patient.createdAt, me.tenant.timezone))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {totalPages > 1 && (
        <nav aria-label="Paginación" className="mt-5 flex justify-center">
          <div className="inline-flex h-10 items-center rounded-lg bg-muted/60 text-sm dark:bg-muted">
            <PageStep label="Página anterior" href={page > 1 ? pageHref(page - 1) : null}><ChevronLeftIcon /></PageStep>
            <span className="px-2 tabular-nums">Página {page.toLocaleString('es-MX')} de {totalPages.toLocaleString('es-MX')}</span>
            <PageStep label="Página siguiente" href={page < totalPages ? pageHref(page + 1) : null}><ChevronRightIcon /></PageStep>
          </div>
        </nav>
      )}
    </>
  );
}

/** Flecha de la paginación; sin destino queda apagada en su lugar, para que el control no se mueva. */
function PageStep({ label, href, children }: { label: string; href: string | null; children: ReactNode }) {
  return href
    ? <Button asChild variant="ghost" size="icon" aria-label={label}><Link href={href}>{children}</Link></Button>
    : <Button variant="ghost" size="icon" aria-label={label} disabled>{children}</Button>;
}
