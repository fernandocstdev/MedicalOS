import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { BILLING_READ_ROLES, hasRole, PAYMENT_METHOD_LABELS } from '@medicalos/types';
import { ChargeStatusChip } from '@/components/charge-status';
import { capitalize, formatDateTime } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import type { ChargeSummary, PatientPayments } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { HistoryPage, LimitNote } from '../../../[id]/history-page';
import { loadPatient } from '../../../[id]/load';
import { RecordTabs } from '../../../[id]/record-tabs';

export const metadata: Metadata = { title: 'Historial de pagos' };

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
  const when = (date: string) => capitalize(formatDateTime(date, me.tenant.timezone));

  const tabs = [
    {
      id: 'pagos', label: 'Pagos', content: payments.length === 0 ? <p className="text-muted-foreground">Sin pagos registrados.</p> : (
        <ul>
          {payments.map((payment) => (
            <Entry key={payment.id} chargeId={payment.charge.id} concept={payment.charge.concept}
              detail={`${payment.refundOfId ? 'Reembolso' : 'Pago'} ${formatFolio(payment.folio)} · ${PAYMENT_METHOD_LABELS[payment.method]} · ${when(payment.createdAt)}`}>
              <span className="font-medium">{payment.refundOfId ? '−' : ''}{formatPrice(payment.amount)}</span>
            </Entry>
          ))}
        </ul>
      ),
    },
    {
      id: 'cobros', label: 'Cobros', content: charges.length === 0 ? <p className="text-muted-foreground">Sin cobros.</p> : (
        <div>
          <ul>
            {charges.map((charge) => (
              <Entry key={charge.id} chargeId={charge.id} concept={charge.concept} detail={when(charge.createdAt)}>
                {charge.status === 'PARTIAL' && <span className="text-muted-foreground">Debe {formatPrice(charge.balance)} de</span>}
                <span className="font-medium">{formatPrice(charge.total)}</span>
                <ChargeStatusChip status={charge.status} />
              </Entry>
            ))}
          </ul>
          <LimitNote count={charges.length} limit={CHARGES_LIMIT} />
        </div>
      ),
    },
  ];

  return (
    <HistoryPage patient={patient} title="Historial de pagos">
      <dl className="flex flex-wrap gap-x-5 gap-y-3 rounded-xl bg-muted px-4 py-3.5 tabular-nums">
        {[['Cobrado', totals.billed], ['Pagado', totals.paid], ['Por pagar', totals.balance]].map(([label, amount], index) => (
          <div key={label} className="flex-1">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className={cn('text-lg font-medium tracking-[-0.02em]', index === 2 && 'font-semibold')}>{formatPrice(amount)}</dd>
          </div>
        ))}
      </dl>
      <RecordTabs tabs={tabs} label="Qué ver del historial" />
    </HistoryPage>
  );
}

/** Un pago o un cobro; lleva a su cuenta. */
function Entry({ chargeId, concept, detail, children }: { chargeId: string; concept: string; detail: string; children: ReactNode }) {
  return (
    <li>
      <Link href={`/cobros/${chargeId}`} className="-mx-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl px-2.5 py-2 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
        <span className="min-w-0 flex-[1_1_12rem]">
          <span className="block font-medium wrap-anywhere">{concept}</span>
          <span className="block text-xs text-muted-foreground tabular-nums">{detail}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">{children}</span>
      </Link>
    </li>
  );
}
