import { DownloadIcon, EyeIcon, LockIcon, PencilIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AUDIT_KIND_LABELS, AUDIT_ROLES, hasRole, type AuditKind } from '@medicalos/types';
import { auditLogQuerySchema } from '@medicalos/validations';
import { FilterChips } from '@/components/filter-chips';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { auditActionText, auditDetailText, type AuditEntry, type AuditLogPage } from '@/lib/audit';
import { authorText } from '@/lib/patient-changes';
import { formatDate } from '@/lib/patients';
import { getMe } from '@/lib/session';
import type { StaffMember } from '@/lib/users';
import { AuditFilters, type AuditFilterValues } from './audit-filters';

const KIND_ICONS: Record<AuditKind, LucideIcon> = { READ: EyeIcon, CHANGE: PencilIcon, EXPORT: DownloadIcon };

const urlFor = (params: Partial<Record<string, string>>) => {
  const search = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return search.size > 0 ? `/configuracion/bitacora?${search}` : '/configuracion/bitacora';
};

/** Quién vio o cambió qué. Solo administradores; consultarla también queda registrado. */
export default async function AuditLogPageView(props: PageProps<'/configuracion/bitacora'>) {
  const [params, me] = await Promise.all([props.searchParams, getMe()]);
  if (!hasRole(me.user.role, AUDIT_ROLES)) redirect('/');
  const text = (name: string) => (typeof params[name] === 'string' ? params[name].trim() : '');

  const values: AuditFilterValues = { userId: text('userId'), patientId: text('patientId'), kind: text('kind'), from: text('from'), to: text('to') };
  const entered = Object.fromEntries(Object.entries(values).filter(([, value]) => value)) as Partial<AuditFilterValues>;
  // Un filtro inválido (fechas invertidas, enlace viejo) se avisa y no se aplica
  const check   = auditLogQuerySchema.safeParse(entered);
  const filters = check.success ? entered : {};
  const before  = auditLogQuerySchema.safeParse({ before: text('before') }).success ? text('before') : '';

  const query = new URLSearchParams({ ...filters, ...(before ? { before } : {}) });
  const [{ items, hasMore, patient }, staff] = await Promise.all([
    apiFetch<AuditLogPage>(`/audit-logs?${query}`),
    apiFetch<StaffMember[]>('/users'),
  ]);

  const people = staff.map(({ id, firstName, lastName }) => ({ id, name: `${firstName} ${lastName}` }));
  const labels: Record<keyof AuditFilterValues, (value: string) => string> = {
    userId:    (value) => people.find(({ id }) => id === value)?.name ?? 'Persona eliminada',
    patientId: () => (patient ? `Paciente: ${patient.firstName} ${patient.lastName}${patient.deleted ? ' (dado de baja)' : ''}` : 'Paciente no encontrado'),
    kind:      (value) => AUDIT_KIND_LABELS[value as AuditKind],
    from:      (value) => `Desde ${formatDate(value)}`,
    to:        (value) => `Hasta ${formatDate(value)}`,
  };
  const applied = Object.entries(filters) as [keyof AuditFilterValues, string][];

  return (
    <>
      <PageHeader title="Bitácora" description="Quién vio o cambió información. No se puede modificar, y consultarla también queda registrado."
        actions={patient && !patient.deleted && <Button asChild variant="outline"><Link href={`/pacientes/${patient.id}`}>Abrir ficha</Link></Button>} />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {/* key: al cambiar los filtros los campos vuelven a su valor inicial */}
        <AuditFilters key={JSON.stringify(values)} filters={values} applied={applied.length} staff={people}
          patient={patient && { id: patient.id, firstName: patient.firstName, lastName: patient.lastName, phone: '' }} />
        {(applied.length > 0 || !check.success) && (
          <FilterChips items={applied.map(([name, value]) => ({ label: labels[name](value), href: urlFor({ ...filters, [name]: undefined }) }))} clearHref="/configuracion/bitacora" />
        )}
        {!check.success && <FieldError className="w-full">{check.error.issues[0]?.message}. Los filtros no se aplicaron.</FieldError>}
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-16 text-center text-sm text-muted-foreground">
          {before ? 'No hay registros anteriores.' : applied.length > 0 ? 'Ningún registro cumple con estos filtros.' : 'Aún no hay registros.'}
        </p>
      ) : (
        <div className="-mx-3">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-full pl-3 md:w-2/5">Qué hizo</TableHead>
                <TableHead className="hidden md:table-cell">Quién</TableHead>
                <TableHead className="hidden md:table-cell">Paciente</TableHead>
                <TableHead className="hidden pr-3 md:table-cell">Cuándo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((entry) => {
                const detail = auditDetailText(entry);
                const when   = formatDateTime(entry.at, me.tenant.timezone);
                const Icon   = entry.action ? KIND_ICONS[entry.kind] : LockIcon;
                return (
                  <TableRow key={entry.id} className="border-border/60 hover:bg-transparent">
                    <TableCell className="pl-3 align-top whitespace-normal wrap-anywhere max-md:pr-3">
                      <div className="flex gap-2.5">
                        <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                        <div className="min-w-0">
                          <p className="font-medium">{auditActionText(entry)}</p>
                          {detail && <p className="text-muted-foreground">{detail}</p>}
                          <div className="text-muted-foreground md:hidden">
                            <p>{authorText(entry.by)} · {when}</p>
                            {entry.patient && <p>Paciente: <PatientLink patient={entry.patient} /></p>}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden min-w-36 align-top whitespace-normal wrap-anywhere md:table-cell">{authorText(entry.by)}</TableCell>
                    <TableCell className="hidden align-top whitespace-normal wrap-anywhere md:table-cell">
                      {entry.patient ? <PatientLink patient={entry.patient} /> : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="hidden pr-3 align-top tabular-nums md:table-cell">
                      {when}
                      {entry.ip && <span className="block text-xs text-muted-foreground">IP {entry.ip}</span>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {(hasMore || before) && (
        <nav aria-label="Paginación" className="mt-5 flex flex-wrap justify-center gap-2">
          {before && <Button asChild variant="ghost"><Link href={urlFor(filters)}>Volver a lo más reciente</Link></Button>}
          {hasMore && <Button asChild variant="outline"><Link href={urlFor({ ...filters, before: items.at(-1)?.id })}>Ver anteriores</Link></Button>}
        </nav>
      )}
    </>
  );
}

/** Deja solo lo de ese paciente; sirve también para los dados de baja, que ya no tienen ficha que abrir. */
function PatientLink({ patient }: { patient: NonNullable<AuditEntry['patient']> }) {
  return (
    <>
      <Link href={urlFor({ patientId: patient.id })} className="link outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {patient.firstName} {patient.lastName}
      </Link>
      {patient.deleted && <span className="text-xs text-muted-foreground"> (dado de baja)</span>}
    </>
  );
}
