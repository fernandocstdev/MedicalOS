import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { BILLING_WRITE_ROLES, hasRole, PAYMENT_METHOD_LABELS } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/lib/agenda';
import { CASH_ENTRY_LABELS, differenceText, type CashSessionDetail } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { loadBilling } from '../../load';
import { CloseCashForm, MovementForm } from '../cash-forms';

export default async function CashSessionPage(props: PageProps<'/cobros/caja/[id]'>) {
  const { id } = await props.params;
  const [me, session] = await Promise.all([getMe(), loadBilling<CashSessionDetail>(`/cash-sessions/${encodeURIComponent(id)}`)]);
  if (!session) return null;
  const timeZone = me.tenant.timezone;
  const canWrite = !session.closedAt && hasRole(me.user.role, BILLING_WRITE_ROLES);

  const cashRows: [string, string][] = [
    ['Efectivo al abrir', formatPrice(session.openingAmount)],
    ['Cobros en efectivo', formatPrice(session.byMethod.CASH)],
    ['Entradas', formatPrice(session.movementsIn)],
    ['Salidas', `${Number(session.movementsOut) > 0 ? '−' : ''}${formatPrice(session.movementsOut)}`],
  ];
  const otherRows: [string, string][] = [['Tarjeta', formatPrice(session.byMethod.CARD)], ['Transferencia', formatPrice(session.byMethod.TRANSFER)]];
  const rows = (items: [string, string][]) => items.map(([label, value]) => (
    <div key={label} className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd>{value}</dd></div>
  ));

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2"><Link href="/cobros/caja"><ArrowLeftIcon /> Caja</Link></Button>
      <PageHeader
        title={session.closedAt ? 'Corte de caja' : 'Caja abierta'}
        description={`${session.branch.name} · Abrió ${session.openedBy.firstName} ${session.openedBy.lastName}, ${formatDateTime(session.openedAt, timeZone)}${
          session.closedAt ? ` · Cerró ${session.closedBy?.firstName} ${session.closedBy?.lastName}, ${formatDateTime(session.closedAt, timeZone)}` : ''}`}
      />
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader><CardTitle>Resumen</CardTitle></CardHeader>
          <CardContent>
            <dl className="flex flex-col gap-2 text-sm tabular-nums">
              {rows(cashRows)}
              <div className="flex justify-between gap-4 border-t pt-2 text-base font-semibold">
                <dt>{session.closedAt ? 'Efectivo esperado' : 'Efectivo en caja'}</dt><dd>{formatPrice(session.cash)}</dd>
              </div>
              {session.closedAt && (
                <>
                  {rows([['Efectivo contado', formatPrice(session.countedAmount!)]])}
                  <div className="flex justify-between gap-4 font-medium"><dt>Resultado</dt><dd>{differenceText(session.difference!, formatPrice)}</dd></div>
                  {session.closingNotes && <p className="text-muted-foreground">{session.closingNotes}</p>}
                </>
              )}
              <div className="mt-2 flex flex-col gap-2 border-t pt-3">{rows(otherRows)}</div>
            </dl>
          </CardContent>
        </Card>

        {canWrite && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Entrada o salida de efectivo</CardTitle>
                <CardDescription>Lo que no es un cobro: cambio, compras, retiros.</CardDescription>
              </CardHeader>
              <CardContent><MovementForm id={session.id} /></CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Cerrar caja</CardTitle>
                <CardDescription>Cuenta el efectivo y anótalo. Una caja cerrada ya no se puede cambiar.</CardDescription>
              </CardHeader>
              <CardContent><CloseCashForm id={session.id} /></CardContent>
            </Card>
          </>
        )}

        <Card>
          <CardHeader><CardTitle>Movimientos</CardTitle></CardHeader>
          <CardContent>
            {session.entries.length === 0 ? <p className="text-sm text-muted-foreground">Sin movimientos.</p> : (
              <ul className="flex flex-col divide-y">
                {session.entries.map((entry, index) => (
                  <li key={index} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm">
                    <span>
                      {CASH_ENTRY_LABELS[entry.kind]} · {entry.charge
                        ? <Link href={`/cobros/${entry.charge.id}`} className="text-primary hover:underline">{entry.concept} ({formatFolio(entry.charge.folio)})</Link>
                        : entry.concept}
                      <span className="block text-muted-foreground">
                        {formatDateTime(entry.at, timeZone)} · {PAYMENT_METHOD_LABELS[entry.method]} · {entry.by.firstName} {entry.by.lastName}
                      </span>
                    </span>
                    <span className="font-medium tabular-nums">{entry.kind === 'REFUND' || entry.kind === 'OUT' ? '−' : ''}{formatPrice(entry.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
