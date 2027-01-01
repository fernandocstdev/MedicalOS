import type { Metadata } from 'next';
import Link from 'next/link';
import { hasRole, PATIENT_RECORD_ROLES, PAYMENT_METHOD_LABELS } from '@medicalos/types';
import { ChargeStatusChip } from '@/components/charge-status';
import { PaperCancelled, Sheet } from '@/components/paper';
import { Fact, Facts } from '@/components/section';
import { SheetLayout } from '@/components/sheet-layout';
import { formatDateTime } from '@/lib/agenda';
import type { Charge } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import { formatPhone } from '@/lib/patients';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { loadBilling } from '../../load';

export const metadata: Metadata = { title: 'Recibo' };

export default async function ReceiptPage(props: PageProps<'/cobros/[id]/recibo'>) {
  const { id } = await props.params;
  const [me, charge] = await Promise.all([getMe(), loadBilling<Charge>(`/charges/${encodeURIComponent(id)}`)]);
  if (!charge) return null;
  const { branch } = charge;
  const line = 'flex justify-between gap-4';

  const patient = `${charge.patient.firstName} ${charge.patient.lastName}`;

  const paper = (
    <Sheet className="gap-5 tabular-nums">
      <header className="border-b pb-4">
        <p className="text-lg font-semibold">{me.tenant.name}</p>
        {branch.name !== me.tenant.name && <p>{branch.name}</p>}
        {branch.address && <p>{branch.address}</p>}
        {branch.phone && <p>Tel. {formatPhone(branch.phone)}</p>}
      </header>
      <div>
        <h2 className="text-xl font-semibold">Recibo de pago</h2>
        <p className="text-muted-foreground">Cobro {formatFolio(charge.folio)} · {formatDateTime(charge.createdAt, me.tenant.timezone)}</p>
      </div>
      {charge.cancelledAt && <PaperCancelled />}
      <p><span className="text-muted-foreground">Paciente: </span><strong>{patient}</strong></p>
      <dl className="flex flex-col gap-1.5">
        {charge.items.map((item, index) => (
          <div key={index} className={line}><dt>{item.quantity > 1 && `${item.quantity} × `}{item.description}</dt><dd>{formatPrice(item.amount)}</dd></div>
        ))}
        {Number(charge.discount) > 0 && <div className={line}><dt>Descuento</dt><dd>−{formatPrice(charge.discount)}</dd></div>}
        <div className={`${line} border-t pt-2 font-semibold`}><dt>Total</dt><dd>{formatPrice(charge.total)}</dd></div>
      </dl>
      <section>
        <h3 className="mb-1 font-semibold">Pagos</h3>
        <dl className="flex flex-col gap-1.5">
          {charge.payments.map((payment) => (
            <div key={payment.id} className={line}>
              <dt>{payment.refundOfId ? 'Reembolso' : 'Pago'} {formatFolio(payment.folio)} · {formatDateTime(payment.createdAt, me.tenant.timezone)} · {PAYMENT_METHOD_LABELS[payment.method]}</dt>
              <dd>{payment.refundOfId ? '−' : ''}{formatPrice(payment.amount)}</dd>
            </div>
          ))}
          <div className={`${line} border-t pt-2`}><dt>Pagado</dt><dd>{formatPrice(charge.paid)}</dd></div>
          {Number(charge.balance) > 0 && <div className={`${line} font-semibold`}><dt>Por pagar</dt><dd>{formatPrice(charge.balance)}</dd></div>}
        </dl>
      </section>
      <p className="text-xs text-muted-foreground">Este recibo no es un comprobante fiscal (CFDI).</p>
    </Sheet>
  );

  return (
    <SheetLayout
      back={{ href: `/cobros/${charge.id}`, label: 'Cobro' }} title="Recibo de pago" reference={`Cobro ${formatFolio(charge.folio)}`}
      status={<ChargeStatusChip status={charge.status} />}
      cancelled={charge.cancelledAt ? {
        reason: charge.cancelReason,
        detail: [formatDateTime(charge.cancelledAt, me.tenant.timezone), charge.cancelledBy && `${charge.cancelledBy.firstName} ${charge.cancelledBy.lastName}`].filter(Boolean).join(' · '),
      } : null}
      facts={
        <Facts>
          <Fact label="Paciente">
            {hasRole(me.user.role, PATIENT_RECORD_ROLES)
              ? <Link href={`/pacientes/${charge.patient.id}`} prefetch={false} className="underline-offset-4 hover:underline">{patient}</Link> : patient}
          </Fact>
          <Fact label="Fecha">{formatDateTime(charge.createdAt, me.tenant.timezone)}</Fact>
          <Fact label="Sucursal">{branch.name}</Fact>
          <Fact label="Pagado">{formatPrice(charge.paid)}</Fact>
          {Number(charge.balance) > 0 && <Fact label="Por pagar">{formatPrice(charge.balance)}</Fact>}
        </Facts>
      }
      paper={paper} />
  );
}
