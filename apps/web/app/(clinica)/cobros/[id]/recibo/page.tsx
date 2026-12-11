import { ArrowLeftIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PAYMENT_METHOD_LABELS } from '@medicalos/types';
import { PrintButton } from '@/components/print-button';
import { Button } from '@/components/ui/button';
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

  return (
    <div className="max-w-xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ml-2"><Link href={`/cobros/${charge.id}`}><ArrowLeftIcon /> Cobro</Link></Button>
        <PrintButton />
      </div>
      <article className="paper flex flex-col gap-5 rounded-xl border p-6 text-sm tabular-nums sm:p-8 print:rounded-none print:border-0 print:p-0">
        <header className="border-b pb-4">
          <p className="text-lg font-semibold">{me.tenant.name}</p>
          {branch.name !== me.tenant.name && <p>{branch.name}</p>}
          {branch.address && <p>{branch.address}</p>}
          {branch.phone && <p>Tel. {formatPhone(branch.phone)}</p>}
        </header>
        <div>
          <h1 className="text-xl font-semibold">Recibo de pago</h1>
          <p className="text-muted-foreground">Cobro {formatFolio(charge.folio)} · {formatDateTime(charge.createdAt, me.tenant.timezone)}</p>
        </div>
        {charge.cancelledAt && <p className="rounded-lg border-2 border-destructive p-3 font-semibold text-destructive">CANCELADO, sin validez.</p>}
        <p><span className="text-muted-foreground">Paciente: </span><strong>{charge.patient.firstName} {charge.patient.lastName}</strong></p>
        <dl className="flex flex-col gap-1.5">
          {charge.items.map((item, index) => (
            <div key={index} className={line}><dt>{item.quantity > 1 && `${item.quantity} × `}{item.description}</dt><dd>{formatPrice(item.amount)}</dd></div>
          ))}
          {Number(charge.discount) > 0 && <div className={line}><dt>Descuento</dt><dd>−{formatPrice(charge.discount)}</dd></div>}
          <div className={`${line} border-t pt-2 font-semibold`}><dt>Total</dt><dd>{formatPrice(charge.total)}</dd></div>
        </dl>
        <section>
          <h2 className="mb-1 font-semibold">Pagos</h2>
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
      </article>
    </div>
  );
}
