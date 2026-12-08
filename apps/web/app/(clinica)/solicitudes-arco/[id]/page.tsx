import { ArrowLeftIcon, FileDownIcon, PencilIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ARCO_REQUEST_TYPE_LABELS } from '@medicalos/types';
import { ArcoStatusChip, DeadlineChip } from '@/components/arco-status';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { ARCO_TYPE_GUIDES, personName, type ArcoRequest } from '@/lib/arco';
import { requireArcoAdmin } from '@/lib/arco-server';
import { formatDate } from '@/lib/patients';
import { ResolveForm } from './resolve-form';

/** Detalle de una solicitud ARCO: qué pidió el titular, el plazo y cómo se resolvió. */
export default async function ArcoRequestPage(props: PageProps<'/solicitudes-arco/[id]'>) {
  const { id } = await props.params;
  const { today, timeZone } = await requireArcoAdmin();

  const request = await apiFetch<ArcoRequest>(`/arco-requests/${encodeURIComponent(id)}`).catch((error) => {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  });
  const pending = request.status === 'PENDING';
  const { patient } = request;

  const details = [
    ['Paciente', personName(patient) + (patient.deleted ? ' (dado de baja)' : '')],
    ['Recibida', formatDate(request.receivedOn)],
    ['Fecha límite', formatDate(request.dueOn)],
    ['Registró', `${personName(request.createdBy)} · ${formatDateTime(request.createdAt, timeZone)}`],
  ] as const;

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/solicitudes-arco"><ArrowLeftIcon /> Solicitudes ARCO</Link>
      </Button>
      <PageHeader
        title={`${ARCO_REQUEST_TYPE_LABELS[request.type]} · ${personName(patient)}`}
        description={
          <span className="mt-1 inline-flex flex-wrap gap-2">
            <ArcoStatusChip status={request.status} />
            {pending && <DeadlineChip dueOn={request.dueOn} today={today} />}
          </span>
        }
      />

      <Card>
        <CardHeader><CardTitle>Solicitud</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-5">
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {details.map(([label, text]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="tabular-nums">{text}</dd>
              </div>
            ))}
          </dl>
          <div>
            <h3 className="text-sm text-muted-foreground">Lo que solicita</h3>
            <p className="whitespace-pre-line">{request.description}</p>
          </div>
        </CardContent>
      </Card>

      {pending ? (
        <Card className="mt-4">
          <CardHeader><CardTitle>Atender la solicitud</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-col gap-3">
              <Alert>
                <AlertTitle>Qué hacer</AlertTitle>
                <AlertDescription>{ARCO_TYPE_GUIDES[request.type]}</AlertDescription>
              </Alert>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/pacientes/${patient.id}/datos`}><FileDownIcon /> Datos del paciente</Link>
                </Button>
                {!patient.deleted && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/pacientes/${patient.id}/editar`}><PencilIcon /> Editar ficha</Link>
                  </Button>
                )}
              </div>
            </div>
            <ResolveForm id={request.id} />
          </CardContent>
        </Card>
      ) : (
        <Card className="mt-4">
          <CardHeader><CardTitle>Respuesta</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="whitespace-pre-line">{request.response}</p>
            <p className="text-sm text-muted-foreground">
              {request.resolvedBy && `${personName(request.resolvedBy)} · `}
              {request.resolvedAt && formatDateTime(request.resolvedAt, timeZone)}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
