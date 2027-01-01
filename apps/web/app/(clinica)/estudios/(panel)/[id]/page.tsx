import { ChevronLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { PersonAvatar } from '@/components/person-avatar';
import { Button } from '@/components/ui/button';
import { initials, localDateOf } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatFolio, type ClinicalDocument } from '@/lib/documents';
import { formatDate } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { StudyResults } from '../../../documentos/study-results';

/** Una orden de estudios: qué resultados llegaron, cuáles faltan, y cómo agregarlos. */
export default async function StudyOrderPage(props: PageProps<'/estudios/[id]'>) {
  const [{ id }, me] = await Promise.all([props.params, getMe()]);
  if (!hasRole(me.user.role, ENCOUNTER_WRITE_ROLES)) redirect('/');
  const order = await apiFetch<ClinicalDocument>(`/documents/${encodeURIComponent(id)}`).catch((error) => {
    if (error instanceof ApiError && [400, 403, 404].includes(error.status)) notFound();
    throw error;
  });
  // Cancelada, o no es una orden de estudios
  if (order.type !== 'STUDY_ORDER' || !order.followUp || !order.studies) notFound();
  const { patient } = order.letterhead;

  return (
    <article className="mx-auto flex w-full max-w-170 flex-col gap-6.5 px-4 pt-5 pb-10 sm:px-6 md:pt-8 md:pb-12">
      <Button asChild variant="ghost" size="sm" className="-mb-3 -ml-2.5 self-start text-foreground xl:hidden">
        <Link href="/estudios"><ChevronLeftIcon />Estudios pendientes</Link>
      </Button>
      <header className="flex flex-wrap items-start justify-between gap-3.5">
        <div className="flex min-w-0 items-center gap-3.5">
          <PersonAvatar initials={initials(patient)} className="size-12 text-base" />
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] wrap-anywhere">
              <Link href={`/pacientes/${order.patientId}`} prefetch={false} className="underline-offset-4 hover:underline">{patient.firstName} {patient.lastName}</Link>
            </h2>
            <p className="text-muted-foreground tabular-nums">Orden {formatFolio(order.folio)}, del {formatDate(localDateOf(order.issuedAt, me.tenant.timezone))}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href={`/consultas/${order.encounterId}`} prefetch={false}>Ver consulta</Link></Button>
          <Button asChild variant="outline"><Link href={`/documentos/${order.id}`} prefetch={false}>Ver orden</Link></Button>
        </div>
      </header>
      <StudyResults key={order.id} order={order} items={order.content.items} studies={order.studies} followUp={order.followUp} timeZone={me.tenant.timezone}>
        {(order.studies.missing === 0 || order.studies.closed) && (
          <p role="status" className="text-muted-foreground">{order.studies.missing === 0 ? 'Ya no falta nada en esta orden.' : 'Esta orden ya no espera resultados.'} Saldrá de la lista al abrir otra.</p>
        )}
      </StudyResults>
    </article>
  );
}
