import { ChevronLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { BILLING_WRITE_ROLES, hasRole, PAYMENT_METHOD_LABELS } from '@medicalos/types';
import { ContextLayout } from '@/components/context-layout';
import { Fact, Facts, Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/agenda';
import { CASH_ENTRY_LABELS, differenceText, type CashSessionDetail } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { loadBilling } from '../../load';
import { MovementButton } from '../cash-forms';

/** Un turno de caja, abierto o ya cerrado: sus movimientos y, a un lado, las cuentas. */
export default async function CashSessionPage(props: PageProps<'/cobros/caja/[id]'>) {
  const { id } = await props.params;
  const [me, session] = await Promise.all([getMe(), loadBilling<CashSessionDetail>(`/cash-sessions/${encodeURIComponent(id)}`)]);
  if (!session) return null;
  const timeZone = me.tenant.timezone;
  const { closedAt } = session;

  const identity = (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-1.5 -ml-2.5 text-foreground"><Link href="/cobros/caja"><ChevronLeftIcon />Caja</Link></Button>
      <h1 className="text-xl font-semibold tracking-[-0.02em]">{closedAt ? 'Corte de caja' : 'Caja abierta'}</h1>
      <p className="text-muted-foreground wrap-anywhere">{session.branch.name}</p>
    </>
  );
  const aside = (
    <>
      <Section title="Efectivo">
        <Facts>
          <Fact label="Fondo inicial">{formatPrice(session.openingAmount)}</Fact>
          <Fact label="Cobrado en efectivo">{formatPrice(session.byMethod.CASH)}</Fact>
          <Fact label="Entradas">{formatPrice(session.movementsIn)}</Fact>
          <Fact label="Salidas">{Number(session.movementsOut) > 0 && '−'}{formatPrice(session.movementsOut)}</Fact>
          <Fact label={closedAt ? 'Debía haber' : 'Debe haber en caja'}><span className="font-semibold">{formatPrice(session.cash)}</span></Fact>
          {closedAt && <Fact label="Contado">{formatPrice(session.countedAmount!)}</Fact>}
          {closedAt && <Fact label="Resultado"><span className="font-semibold">{differenceText(session.difference!, formatPrice)}</span></Fact>}
        </Facts>
      </Section>
      <Section title="Otras formas de pago">
        <Facts>
          <Fact label="Tarjeta">{formatPrice(session.byMethod.CARD)}</Fact>
          <Fact label="Transferencia">{formatPrice(session.byMethod.TRANSFER)}</Fact>
        </Facts>
      </Section>
      <Section title="Turno">
        <Facts>
          <Fact label="Abrió">{session.openedBy.firstName} {session.openedBy.lastName}, {formatDateTime(session.openedAt, timeZone)}</Fact>
          {closedAt && <Fact label="Cerró">{session.closedBy?.firstName} {session.closedBy?.lastName}, {formatDateTime(closedAt, timeZone)}</Fact>}
          {session.closingNotes && <Fact label="Notas">{session.closingNotes}</Fact>}
        </Facts>
      </Section>
    </>
  );

  return (
    <ContextLayout asideFirst asideLabel="Cuentas del turno" identity={identity} aside={aside} actions={!closedAt && hasRole(me.user.role, BILLING_WRITE_ROLES) && (
      <>
        <MovementButton id={session.id} />
        <Button asChild><Link href="/cobros/caja">Hacer el corte</Link></Button>
      </>
    )}>
      <Section title="Movimientos">
        {session.entries.length === 0 ? <p className="text-muted-foreground">Sin movimientos.</p> : (
          <ul className="divide-y border-t">
            {session.entries.map((entry, index) => (
              <li key={index} className="flex items-center justify-between gap-4 py-2.5">
                <span className="min-w-0 wrap-anywhere">
                  {CASH_ENTRY_LABELS[entry.kind]}: {entry.charge
                    ? <Link href={`/cobros/${entry.charge.id}`} className="link">{entry.concept} ({formatFolio(entry.charge.folio)})</Link>
                    : entry.concept}
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {PAYMENT_METHOD_LABELS[entry.method]}, {formatDateTime(entry.at, timeZone)} · {entry.by.firstName} {entry.by.lastName}
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">{entry.kind === 'REFUND' || entry.kind === 'OUT' ? '−' : ''}{formatPrice(entry.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </ContextLayout>
  );
}
