import { ArrowLeftIcon, PrinterIcon } from 'lucide-react';
import Link from 'next/link';
import { BILLING_ADMIN_ROLES, BILLING_WRITE_ROLES, hasRole, PATIENT_RECORD_ROLES, PAYMENT_METHOD_LABELS, QUOTE_ROLES } from '@medicalos/types';
import { ChargeStatusChip } from '@/components/charge-status';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/lib/agenda';
import type { Charge } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { loadBilling } from '../load';
import { Corrections, PaymentForm } from './charge-actions';

export default async function ChargePage(props: PageProps<'/cobros/[id]'>) {
  const { id } = await props.params;
  const [me, charge] = await Promise.all([getMe(), loadBilling<Charge>(`/charges/${encodeURIComponent(id)}`)]);
  if (!charge) return null;
  const timeZone = me.tenant.timezone;
  const role = me.user.role;
  const open = charge.status === 'PENDING' || charge.status === 'PARTIAL';
  const name = `${charge.patient.firstName} ${charge.patient.lastName}`;

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2"><Link href="/cobros"><ArrowLeftIcon /> Cobros</Link></Button>
      <PageHeader
        title={hasRole(role, PATIENT_RECORD_ROLES) ? <Link href={`/pacientes/${charge.patient.id}`} className="hover:underline">{name}</Link> : name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
            Cobro {formatFolio(charge.folio)} · {formatDateTime(charge.createdAt, timeZone)} <ChargeStatusChip status={charge.status} />
          </span>
        }
        actions={
          <>
            {charge.appointmentId && hasRole(role, PATIENT_RECORD_ROLES) && (
              <Button asChild variant="outline"><Link href={`/agenda/citas/${charge.appointmentId}`}>Ver cita</Link></Button>
            )}
            {charge.quote && hasRole(role, QUOTE_ROLES) && (
              <Button asChild variant="outline"><Link href={`/presupuestos/${charge.quote.id}`}>Ver presupuesto</Link></Button>
            )}
            {charge.payments.length > 0 && <Button asChild variant="outline"><Link href={`/cobros/${charge.id}/recibo`}><PrinterIcon /> Recibo</Link></Button>}
          </>
        }
      />

      <div className="flex flex-col gap-4">
        {charge.cancelledAt && (
          <Alert variant="destructive">
            <AlertDescription>
              Cancelado el {formatDateTime(charge.cancelledAt, timeZone)} por {charge.cancelledBy?.firstName} {charge.cancelledBy?.lastName}: {charge.cancelReason}
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader><CardTitle>Cuenta</CardTitle></CardHeader>
          <CardContent><Account charge={charge} /></CardContent>
        </Card>

        {open && hasRole(role, BILLING_WRITE_ROLES) && (
          <Card>
            <CardHeader><CardTitle>Registrar pago</CardTitle></CardHeader>
            <CardContent><PaymentForm key={charge.balance} id={charge.id} balance={charge.balance} /></CardContent>
          </Card>
        )}

        {charge.payments.length > 0 && (
          <Card>
            <CardHeader><CardTitle>Pagos</CardTitle></CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y">
                {charge.payments.map((payment) => (
                  <li key={payment.id} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm">
                    <span>
                      {payment.refundOfId ? 'Reembolso' : 'Pago'} <span className="tabular-nums">{formatFolio(payment.folio)}</span> · {PAYMENT_METHOD_LABELS[payment.method]}
                      <span className="block text-muted-foreground">
                        {formatDateTime(payment.createdAt, timeZone)} · {payment.createdBy.firstName} {payment.createdBy.lastName}{payment.notes && ` · ${payment.notes}`}
                      </span>
                    </span>
                    <span className="font-medium tabular-nums">{payment.refundOfId ? '−' : ''}{formatPrice(payment.amount)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {hasRole(role, BILLING_ADMIN_ROLES) && !charge.cancelledAt && <Corrections charge={charge} />}
      </div>
    </div>
  );
}

function Account({ charge }: { charge: Charge }) {
  const totals: [string, string][] = [
    ...(Number(charge.discount) > 0
      ? [['Subtotal', formatPrice(charge.subtotal)], [`Descuento (${charge.discountReason})`, `−${formatPrice(charge.discount)}`]] as [string, string][] : []),
    ['Total', formatPrice(charge.total)],
    ['Pagado', formatPrice(charge.paid)],
  ];
  return (
    <dl className="flex flex-col gap-2 text-sm tabular-nums">
      {charge.items.map((item, index) => (
        <div key={index} className="flex justify-between gap-4">
          <dt>{item.description}{item.quantity > 1 && <span className="text-muted-foreground"> · {item.quantity} × {formatPrice(item.unitPrice)}</span>}</dt>
          <dd>{formatPrice(item.amount)}</dd>
        </div>
      ))}
      <div className="mt-1 flex flex-col gap-2 border-t pt-3">
        {totals.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd>{value}</dd></div>
        ))}
        {!charge.cancelledAt && (
          <div className="flex justify-between gap-4 text-base font-semibold"><dt>Por pagar</dt><dd>{formatPrice(charge.balance)}</dd></div>
        )}
      </div>
    </dl>
  );
}
