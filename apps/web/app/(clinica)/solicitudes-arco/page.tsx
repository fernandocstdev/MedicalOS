import Link from 'next/link';
import { ARCO_REQUEST_TYPE_LABELS } from '@medicalos/types';
import { ArcoStatusChip, DeadlineChip } from '@/components/arco-status';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { localDateOf } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { personName, type ArcoRequest } from '@/lib/arco';
import { requireArcoAdmin } from '@/lib/arco-server';
import { formatDate } from '@/lib/patients';
import { cn } from '@/lib/utils';

const FILTERS = [
  { value: 'pendientes', label: 'Pendientes' },
  { value: 'resueltas',  label: 'Resueltas' },
  { value: 'todas',      label: 'Todas' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

const EMPTY: Record<Filter, string> = {
  pendientes: 'No hay solicitudes pendientes.',
  resueltas:  'Aún no se ha resuelto ninguna solicitud.',
  todas:      'Aún no se ha registrado ninguna solicitud.',
};

/** Solicitudes de derechos ARCO de los pacientes, con su plazo legal de respuesta. Solo administradores. */
export default async function ArcoRequestsPage(props: PageProps<'/solicitudes-arco'>) {
  const params = await props.searchParams;
  const filter: Filter = FILTERS.some((item) => item.value === params.estado) ? (params.estado as Filter) : 'pendientes';
  const { today, timeZone } = await requireArcoAdmin();

  const query = filter === 'pendientes' ? '?status=PENDING' : '';
  const all = await apiFetch<ArcoRequest[]>(`/arco-requests${query}`);
  const requests = filter === 'resueltas' ? all.filter((request) => request.status !== 'PENDING') : all;

  return (
    <>
      <PageHeader
        title="Solicitudes ARCO"
        description="Acceso, rectificación, cancelación y oposición. La ley da 20 días hábiles para responder."
        actions={<Button asChild><Link href="/solicitudes-arco/nueva">Registrar solicitud</Link></Button>}
      />

      <nav aria-label="Filtrar solicitudes" className="mb-4 inline-flex gap-1 text-sm">
        {FILTERS.map(({ value, label }) => (
          <Link
            key={value}
            href={value === 'pendientes' ? '/solicitudes-arco' : `/solicitudes-arco?estado=${value}`}
            aria-current={filter === value ? 'page' : undefined}
            className={cn(
              'rounded-lg px-4 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
              filter === value && 'bg-accent font-medium text-accent-foreground hover:text-accent-foreground',
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      <Card className="py-0">
        {requests.length === 0 ? (
          <p className="px-4 py-12 text-center text-muted-foreground">{EMPTY[filter]}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Paciente</TableHead>
                <TableHead className="hidden sm:table-cell">Derecho</TableHead>
                <TableHead className="hidden sm:table-cell">Recibida</TableHead>
                <TableHead>Plazo</TableHead>
                <TableHead className="pr-4">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((request) => (
                <TableRow key={request.id}>
                  <TableCell className="pl-4">
                    <Link href={`/solicitudes-arco/${request.id}`} className="font-medium text-primary hover:underline">
                      {personName(request.patient)}
                    </Link>
                    {request.patient.deleted && <span className="ml-2 text-xs text-muted-foreground">(dado de baja)</span>}
                    <span className="block text-xs text-muted-foreground sm:hidden">{ARCO_REQUEST_TYPE_LABELS[request.type]}</span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{ARCO_REQUEST_TYPE_LABELS[request.type]}</TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{formatDate(request.receivedOn)}</TableCell>
                  <TableCell>
                    {request.status === 'PENDING'
                      ? <DeadlineChip dueOn={request.dueOn} today={today} />
                      : <span className="text-sm text-muted-foreground tabular-nums">
                          Resuelta el {formatDate(localDateOf(request.resolvedAt ?? request.createdAt, timeZone))}
                        </span>}
                  </TableCell>
                  <TableCell className="pr-4"><ArcoStatusChip status={request.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
