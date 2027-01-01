import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BILLING_WRITE_ROLES, hasRole, QUOTE_ROLES } from '@medicalos/types';
import { CancelIssued } from '@/components/cancel-issued';
import { ChargeQuoteButton } from '@/components/charge-quote-button';
import { ChargeStatusChip } from '@/components/charge-status';
import { DocumentLetterhead } from '@/components/document-letterhead';
import { PaperCancelled, Sheet, SHEET_HEIGHT } from '@/components/paper';
import { QuoteStatusChip } from '@/components/quote-status';
import { Fact, Facts, Section } from '@/components/section';
import { SheetLayout } from '@/components/sheet-layout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { doctorName, formatDateTime, formatLongDate, localDateOf } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { ageAt, formatFolio } from '@/lib/documents';
import type { Quote } from '@/lib/quotes';
import { formatDate } from '@/lib/patients';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { cancelQuote } from '../actions';
import { QuoteResponse } from './quote-response';

/** `null`: sin permiso. Memoizado: el título y la página hacen una sola consulta (y un registro en la bitácora). */
const loadQuote = cache(async (id: string): Promise<Quote | null> => {
  const me = await getMe();
  if (!hasRole(me.user.role, QUOTE_ROLES)) return null;
  try {
    return await apiFetch<Quote>(`/quotes/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
});

/** El título es el nombre de archivo que propone el navegador al guardar como PDF; sin datos del paciente. */
export async function generateMetadata(props: PageProps<'/presupuestos/[id]'>): Promise<Metadata> {
  const quote = await loadQuote((await props.params).id);
  return { title: quote ? `Presupuesto ${formatFolio(quote.folio)}` : 'MedicalOS' };
}

const CHARGE_BOX = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl bg-muted px-4 py-3';

export default async function QuotePage(props: PageProps<'/presupuestos/[id]'>) {
  const { id } = await props.params;
  const [me, quote] = await Promise.all([getMe(), loadQuote(id)]);
  if (!quote) return <Alert variant="destructive"><AlertDescription>No tienes permiso para ver este presupuesto.</AlertDescription></Alert>;

  const { letterhead, status } = quote;
  const { patient, provider } = letterhead;
  const timeZone = me.tenant.timezone;
  const line = 'flex justify-between gap-4';

  const paper = (
    <Sheet className={SHEET_HEIGHT}>
      <DocumentLetterhead {...letterhead} />

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">Presupuesto</h2>
        <p className="tabular-nums text-muted-foreground">Folio {formatFolio(quote.folio)} · {formatLongDate(localDateOf(quote.createdAt, timeZone))}</p>
      </div>

      {quote.cancelledAt && (
        <PaperCancelled reason={quote.cancelReason}
          detail={quote.cancelledBy ? `${doctorName(quote.cancelledBy)}, ${formatLongDate(localDateOf(quote.cancelledAt, timeZone)).toLowerCase()}` : undefined} />
      )}

      <p>
        <span className="text-muted-foreground">Paciente: </span>
        <strong>{patient.firstName} {patient.lastName}</strong> · {ageAt(patient.dateOfBirth, quote.createdAt)}
      </p>

      <div className="tabular-nums">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b">
              <th scope="col" className="py-2 pr-4 font-semibold">Tratamiento</th>
              <th scope="col" className="py-2 text-right font-semibold">Precio</th>
            </tr>
          </thead>
          <tbody>
            {quote.items.map((item, index) => (
              <tr key={index} className="break-inside-avoid border-b align-top">
                <td className="py-2 pr-4 wrap-anywhere">
                  {item.description}
                  {item.detail && <span className="block text-muted-foreground">{item.detail}</span>}
                  {item.quantity > 1 && <span className="block text-muted-foreground">{item.quantity} × {formatPrice(item.unitPrice)}</span>}
                </td>
                <td className="py-2 text-right whitespace-nowrap">{formatPrice(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="mt-3 ml-auto flex max-w-64 break-inside-avoid flex-col gap-1.5">
          {Number(quote.discount) > 0 && (
            <>
              <div className={line}><dt>Subtotal</dt><dd>{formatPrice(quote.subtotal)}</dd></div>
              <div className={line}><dt>Descuento</dt><dd>−{formatPrice(quote.discount)}</dd></div>
            </>
          )}
          <div className={`${line} text-base font-semibold`}><dt>Total</dt><dd>{formatPrice(quote.total)}</dd></div>
        </dl>
      </div>

      <p>Vigente hasta el <strong>{formatLongDate(quote.validUntil)}</strong>.</p>

      {quote.notes && (
        <section className="break-inside-avoid">
          <h3 className="font-semibold">Notas</h3>
          <p className="whitespace-pre-line wrap-anywhere">{quote.notes}</p>
        </section>
      )}

      <footer className="mt-auto grid break-inside-avoid gap-x-10 gap-y-16 pt-20 text-center sm:grid-cols-2 print:grid-cols-2">
        <div className="border-t border-foreground pt-2">
          <p>{doctorName(provider)}</p>
          <p className="text-muted-foreground">Cédula profesional {provider.licenseNumber}</p>
        </div>
        <div className="border-t border-foreground pt-2">
          <p>{patient.firstName} {patient.lastName}</p>
          <p className="text-muted-foreground">Firma de aceptación del paciente</p>
        </div>
      </footer>
    </Sheet>
  );

  return (
    <SheetLayout
      back={{ href: `/pacientes/${quote.patientId}`, label: `${patient.firstName} ${patient.lastName}` }} title="Presupuesto" reference={`Folio ${formatFolio(quote.folio)}`}
      actions={quote.canCancel && <CancelIssued noun="presupuesto" action={cancelQuote.bind(null, quote.id)} />}
      cancelled={quote.cancelledAt ? {
        reason: quote.cancelReason,
        detail: [formatDateTime(quote.cancelledAt, timeZone), quote.cancelledBy && doctorName(quote.cancelledBy)].filter(Boolean).join(' · '),
      } : null}
      facts={
        <Facts>
          <Fact label="Paciente"><Link href={`/pacientes/${quote.patientId}`} prefetch={false} className="underline-offset-4 hover:underline">{patient.firstName} {patient.lastName}</Link></Fact>
          <Fact label="Médico">{doctorName(provider)}</Fact>
          <Fact label="Creado">{formatDate(localDateOf(quote.createdAt, timeZone))}</Fact>
          <Fact label="Vigente hasta">{formatDate(quote.validUntil)}</Fact>
        </Facts>
      }
      paper={paper}>
      {status !== 'CANCELLED' && (
        <Section title="Respuesta del paciente" action={<QuoteStatusChip status={status} />}>
          <p className="text-muted-foreground">
            {quote.respondedAt && quote.respondedBy && `La registró ${doctorName(quote.respondedBy)} el ${formatDateTime(quote.respondedAt, timeZone)}. `}
            {status === 'PENDING' && `Puede aceptarlo hasta el ${formatDate(quote.validUntil)}. `}
            {status === 'EXPIRED' && `Venció el ${formatDate(quote.validUntil)}. Si el paciente lo quiere, haz uno nuevo. `}
            {quote.charged ? 'Ya se está cobrando: para cambiar la respuesta o cancelarlo, primero se cancela el cobro.'
              : status !== 'EXPIRED' && 'No se edita: si algo cambia, haz otro.'}
          </p>
          {quote.canRespond && <QuoteResponse key={status} id={quote.id} status={status} />}
        </Section>
      )}
      {quote.charge && (
        <Section title="Cobro" action={<ChargeStatusChip status={quote.charge.status} />}>
          <div className={CHARGE_BOX}>
            <p className="min-w-0 flex-1 basis-55 tabular-nums">Pagado {formatPrice(quote.charge.paid)} · Falta {formatPrice(quote.charge.balance)}</p>
            <Button asChild variant="outline"><Link href={`/cobros/${quote.charge.id}`}>Ver cobro</Link></Button>
          </div>
        </Section>
      )}
      {status === 'ACCEPTED' && !quote.charged && hasRole(me.user.role, BILLING_WRITE_ROLES) && (
        <Section title="Cobro">
          <div className={CHARGE_BOX}>
            <p className="min-w-0 flex-1 basis-55">Se abre una cuenta por {formatPrice(quote.total)}. Puede pagarse completa o en partes.</p>
            <ChargeQuoteButton id={quote.id} />
          </div>
        </Section>
      )}
    </SheetLayout>
  );
}
