import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BILLING_READ_ROLES, hasRole, PAYMENT_METHOD_LABELS } from '@medicalos/types';
import { ChargeList } from '@/components/charge-list';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, formatDateTime } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import type { ChargeSummary, PatientPayments } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import { formatRecordNumber } from '@/lib/patients';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { loadPatient } from '../load';

/** Tope de `GET /charges` */
const CHARGES_LIMIT = 200;

/** Todo lo que se le ha cobrado a un paciente, cada pago y reembolso, y cuánto debe. */
export default async function PatientPaymentsPage(props: PageProps<'/pacientes/[id]/pagos'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);
  if (!hasRole(me.user.role, BILLING_READ_ROLES)) redirect(`/pacientes/${patient.id}`);
  const [{ totals, payments }, charges] = await Promise.all([
    apiFetch<PatientPayments>(`/patients/${encodeURIComponent(patient.id)}/payments`),
    apiFetch<ChargeSummary[]>(`/charges?${new URLSearchParams({ patientId: patient.id })}`),
  ]);
  const timeZone = me.tenant.timezone;

  return (
    <>
      <PageHeader title="Historial de pagos"
        description={`${patient.firstName} ${patient.lastName} · ${formatRecordNumber(patient.recordNumber)}`} />

      <dl className="mb-6 grid gap-4 tabular-nums sm:grid-cols-3">
        {[['Cobrado', totals.billed], ['Pagado', totals.paid], ['Por pagar', totals.balance]].map(([label, amount]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-medium tracking-[-0.03em]">{formatPrice(amount)}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Pagos</CardTitle></CardHeader>
          <CardContent>
            {payments.length === 0 ? <p className="text-sm text-muted-foreground">Sin pagos registrados.</p> : (
              <ul className="flex flex-col divide-y">
                {payments.map((payment) => (
                  <li key={payment.id}>
                    <Link href={`/cobros/${payment.charge.id}`} className="flex justify-between gap-4 py-2.5 text-sm hover:bg-muted/50">
                      <span className="min-w-0">
                        {payment.refundOfId ? 'Reembolso' : 'Pago'} <span className="tabular-nums">{formatFolio(payment.folio)}</span> · {PAYMENT_METHOD_LABELS[payment.method]}
                        <span className="block text-muted-foreground">{capitalize(formatDateTime(payment.createdAt, timeZone))} · {payment.charge.concept}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">{payment.refundOfId ? '−' : ''}{formatPrice(payment.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Cobros</CardTitle></CardHeader>
          <CardContent>
            {charges.length === 0 ? <p className="text-sm text-muted-foreground">Sin cobros.</p> : <ChargeList charges={charges} timeZone={timeZone} />}
            {charges.length >= CHARGES_LIMIT && <p className="mt-2 text-xs text-muted-foreground">Se muestran los {CHARGES_LIMIT} más recientes.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
