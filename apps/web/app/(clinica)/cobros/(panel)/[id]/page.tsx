import { ChevronLeftIcon, PrinterIcon } from 'lucide-react';
import Link from 'next/link';
import { BILLING_ADMIN_ROLES, BILLING_WRITE_ROLES, hasRole, PATIENT_RECORD_ROLES, PAYMENT_METHOD_LABELS, QUOTE_ROLES } from '@medicalos/types';
import { ChargeStatusChip } from '@/components/charge-status';
import { Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatDateTime, formatShortDate, formatTime } from '@/lib/agenda';
import type { Charge } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { AccountLine } from '../../account-line';
import { loadBilling } from '../../load';
import { Corrections, PaymentForm } from './charge-actions';

export default async function ChargePage(props: PageProps<'/cobros/[id]'>) {
  const [{ id }, { ver }] = await Promise.all([props.params, props.searchParams]);
  const [me, charge] = await Promise.all([getMe(), loadBilling<Charge>(`/charges/${encodeURIComponent(id)}`)]);
  if (!charge) return null;
  const timeZone = me.tenant.timezone;
  const role = me.user.role;
  const open = charge.status === 'PENDING' || charge.status === 'PARTIAL';
  const canWrite = hasRole(role, BILLING_WRITE_ROLES);
  const receipt = `/cobros/${charge.id}/recibo`;
  const links = [
    ...(hasRole(role, PATIENT_RECORD_ROLES) ? [{ href: `/pacientes/${charge.patient.id}`, label: 'Ver ficha' }] : []),
    ...(charge.appointmentId && hasRole(role, PATIENT_RECORD_ROLES) ? [{ href: `/agenda/citas/${charge.appointmentId}`, label: 'Ver cita' }] : []),
    ...(charge.quote && hasRole(role, QUOTE_ROLES) ? [{ href: `/presupuestos/${charge.quote.id}`, label: 'Ver presupuesto' }] : []),
  ];

  return (
    <article aria-label="Cobro elegido" className="mx-auto flex w-full max-w-170 flex-col gap-6 px-4 pt-5 pb-10 sm:px-6 md:px-8 md:pt-7 xl:px-6">
      <Button asChild variant="ghost" size="sm" className="-mb-3 -ml-2.5 self-start text-foreground xl:hidden">
        <Link href={ver === 'todos' ? '/cobros?ver=todos' : '/cobros'}><ChevronLeftIcon />Cobros</Link>
      </Button>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg leading-snug font-semibold tracking-[-0.01em] wrap-anywhere">{charge.patient.firstName} {charge.patient.lastName}</h2>
          <p className="text-xs text-muted-foreground tabular-nums">Cobro {formatFolio(charge.folio)}, {formatShortDate(charge.createdAt, timeZone)}, {formatTime(charge.createdAt, timeZone)}</p>
          {links.length > 0 && (
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {links.map(({ href, label }) => <Link key={href} href={href} className="link">{label}</Link>)}
            </p>
          )}
        </div>
        <ChargeStatusChip status={charge.status} />
      </header>

      {charge.cancelledAt && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">
            Cancelado el {formatDateTime(charge.cancelledAt, timeZone)} por {charge.cancelledBy?.firstName} {charge.cancelledBy?.lastName}: {charge.cancelReason}
          </AlertDescription>
        </Alert>
      )}

      <Section title="Cuenta">
        <dl>
          {charge.items.map((item, index) => (
            <AccountLine key={index} label={item.description} amount={formatPrice(item.amount)} note={item.quantity > 1 && `${item.quantity} × ${formatPrice(item.unitPrice)}`} />
          ))}
          {Number(charge.discount) > 0 && <AccountLine label="Descuento" note={charge.discountReason} amount={`−${formatPrice(charge.discount)}`} />}
          <AccountLine label="Total" amount={formatPrice(charge.total)} strong />
        </dl>
      </Section>

      <Section title="Pagos" action={open && charge.payments.length > 0 && <Link href={receipt} className="link text-xs text-muted-foreground">Ver recibo</Link>}>
        {charge.payments.length === 0 ? <p className="text-muted-foreground">{open ? 'Aún no hay pagos.' : 'Sin pagos.'}</p> : (
          <dl>
            {charge.payments.map((payment) => (
              <AccountLine key={payment.id} amount={`${payment.refundOfId ? '−' : ''}${formatPrice(payment.amount)}`}
                label={`${payment.refundOfId ? 'Reembolso, ' : ''}${payment.refundOfId ? PAYMENT_METHOD_LABELS[payment.method].toLowerCase() : PAYMENT_METHOD_LABELS[payment.method]}, ${formatShortDate(payment.createdAt, timeZone)}`}
                note={[formatFolio(payment.folio), `${payment.createdBy.firstName} ${payment.createdBy.lastName}`, payment.notes].filter(Boolean).join(' · ')} />
            ))}
          </dl>
        )}
      </Section>

      {open && (
        <section aria-label="Por pagar" className="flex flex-col gap-3.5 rounded-xl bg-muted p-4">
          <p className="flex justify-between gap-4 font-semibold tabular-nums"><span>Por pagar</span><span>{formatPrice(charge.balance)}</span></p>
          {canWrite && <PaymentForm key={`${charge.id}-${charge.balance}`} id={charge.id} balance={charge.balance} />}
        </section>
      )}
      {!open && charge.payments.length > 0 && (
        <Button asChild variant="outline" size="lg"><Link href={receipt}><PrinterIcon data-icon="inline-start" strokeWidth={1.75} />Ver recibo</Link></Button>
      )}

      {hasRole(role, BILLING_ADMIN_ROLES) && !charge.cancelledAt && <Corrections key={charge.id} charge={charge} />}
    </article>
  );
}
