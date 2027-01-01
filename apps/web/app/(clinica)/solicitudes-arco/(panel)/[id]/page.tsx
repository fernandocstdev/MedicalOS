import { ChevronLeftIcon, ClockAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ARCO_REQUEST_TYPE_LABELS } from '@medicalos/types';
import { ArcoStatusChip } from '@/components/arco-status';
import { Fact, Facts, Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { ARCO_TYPE_GUIDES, deadlineOf, personName, type ArcoRequest } from '@/lib/arco';
import { requireArcoAdmin } from '@/lib/arco-server';
import { formatDate } from '@/lib/patients';
import { cn } from '@/lib/utils';
import { ResolveForm } from './resolve-form';

/** Detalle de una solicitud ARCO: qué pidió el titular, el plazo y cómo se resolvió. */
export default async function ArcoRequestPage(props: PageProps<'/solicitudes-arco/[id]'>) {
  const [{ id }, { estado }, { today, timeZone }] = await Promise.all([props.params, props.searchParams, requireArcoAdmin()]);
  const request = await apiFetch<ArcoRequest>(`/arco-requests/${encodeURIComponent(id)}`).catch((error) => {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  });
  const { patient } = request;
  const pending = request.status === 'PENDING';
  const { tone, remaining } = deadlineOf(request.dueOn, today);
  const left = `${remaining === 1 ? 'Queda 1 día hábil' : `Quedan ${remaining} días hábiles`}`;

  return (
    <article className="mx-auto flex w-full max-w-170 flex-col gap-6.5 px-4 pt-5 pb-10 sm:px-6 md:pt-8 md:pb-12">
      <Button asChild variant="ghost" size="sm" className="-mb-3 -ml-2.5 self-start text-foreground xl:hidden">
        <Link href={estado === 'resueltas' || estado === 'todas' ? `/solicitudes-arco?estado=${estado}` : '/solicitudes-arco'}><ChevronLeftIcon />Solicitudes ARCO</Link>
      </Button>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">{ARCO_REQUEST_TYPE_LABELS[request.type]}</h2>
          <p className="wrap-anywhere text-muted-foreground">
            {patient.deleted ? `${personName(patient)} (dado de baja)` : <Link href={`/pacientes/${patient.id}`} className="link">{personName(patient)}</Link>}
          </p>
        </div>
        <ArcoStatusChip status={request.status} />
      </header>

      {pending && tone !== 'ok' && (
        <p className={cn('flex items-center gap-2.5 rounded-xl px-4 py-3', tone === 'overdue' ? 'bg-destructive-soft text-destructive' : 'bg-primary text-primary-foreground')}>
          <ClockAlertIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
          {tone === 'overdue' ? `El plazo venció el ${formatDate(request.dueOn)}. Responde cuanto antes.`
            : remaining === 0 ? 'Hoy es el último día para responder.' : `${left} para responder. Vence el ${formatDate(request.dueOn)}.`}
        </p>
      )}

      <Section title="Solicitud">
        <Facts>
          <Fact label="Recibida">{formatDate(request.receivedOn)}</Fact>
          <Fact label="Fecha límite">{formatDate(request.dueOn)}{pending && tone === 'ok' && <span className="text-muted-foreground"> · {left.toLowerCase()}</span>}</Fact>
          <Fact label="Registró">{personName(request.createdBy)}, {formatDateTime(request.createdAt, timeZone)}</Fact>
        </Facts>
        <p className="mt-3.5 max-w-prose text-base wrap-anywhere whitespace-pre-line">{request.description}</p>
      </Section>

      {pending ? (
        <section aria-labelledby="atender" className="flex flex-col gap-3.5">
          <div>
            <h3 id="atender" className="font-semibold">Atender la solicitud</h3>
            <p className="mt-0.5 max-w-prose text-muted-foreground">{ARCO_TYPE_GUIDES[request.type]}</p>
          </div>
          {/* La copia de los datos sigue disponible aunque el paciente esté dado de baja; su ficha, no */}
          <ResolveForm key={request.id} id={request.id} link={request.type === 'ACCESS' || patient.deleted
            ? { href: `/pacientes/${patient.id}/datos`, label: 'Datos del paciente' }
            : { href: `/pacientes/${patient.id}?vista=datos`, label: 'Abrir ficha' }} />
        </section>
      ) : (
        <Section title="Respuesta" action={
          <span className="text-xs text-muted-foreground tabular-nums">
            {[request.resolvedBy && personName(request.resolvedBy), request.resolvedAt && formatDateTime(request.resolvedAt, timeZone)].filter(Boolean).join(', ')}
          </span>
        }>
          <p className="max-w-prose text-base wrap-anywhere whitespace-pre-line">{request.response}</p>
        </Section>
      )}
    </article>
  );
}
