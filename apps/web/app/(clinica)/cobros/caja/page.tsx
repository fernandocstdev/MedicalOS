import Link from 'next/link';
import { BILLING_WRITE_ROLES, hasRole } from '@medicalos/types';
import { RowLink } from '@/components/row-link';
import { Fact, Facts, Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime, formatShortDate, formatTime, localDateOf, todayIn } from '@/lib/agenda';
import { differenceText, type CashOverview, type CashSessionDetail } from '@/lib/billing';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { BillingHeader } from '../billing-header';
import { loadBilling } from '../load';
import { CloseCashForm, MovementButton, OpenCashForm } from './cash-forms';

export default async function CashPage() {
  const [me, overview] = await Promise.all([getMe(), loadBilling<CashOverview>('/cash-sessions')]);
  if (!overview) return null;
  const branches = await Promise.all(overview.branches.map(async ({ session, ...branch }) => (
    { ...branch, session: session && await loadBilling<CashSessionDetail>(`/cash-sessions/${session.id}`) })));
  const timeZone = me.tenant.timezone;
  const canWrite = hasRole(me.user.role, BILLING_WRITE_ROLES);
  const several  = branches.length > 1;
  const since = (iso: string) => (localDateOf(iso, timeZone) === todayIn(timeZone) ? `desde las ${formatTime(iso, timeZone)}` : `desde el ${formatShortDate(iso, timeZone)}, ${formatTime(iso, timeZone)}`);

  return (
    <div className="flex flex-col gap-7 text-sm">
      <BillingHeader section="cash" description="Para cobrar en efectivo, la caja debe estar abierta" canCharge={canWrite} />
      {branches.map(({ id, name, session }) => (session ? (
        <div key={id} className="grid gap-x-10 gap-y-7 md:grid-cols-2">
          <Section title={several ? name : 'Caja abierta'}
            action={<span className="text-xs text-muted-foreground tabular-nums">{several && 'Abierta '}{since(session.openedAt)}, por {session.openedBy.firstName} {session.openedBy.lastName}</span>}>
            <Facts>
              <Fact label="Fondo inicial">{formatPrice(session.openingAmount)}</Fact>
              <Fact label="Cobrado en efectivo">{formatPrice(session.byMethod.CASH)}</Fact>
              {Number(session.movementsIn) > 0 && <Fact label="Entradas">{formatPrice(session.movementsIn)}</Fact>}
              {Number(session.movementsOut) > 0 && <Fact label="Salidas">−{formatPrice(session.movementsOut)}</Fact>}
              <Fact label="Debe haber en caja"><span className="font-semibold">{formatPrice(session.cash)}</span></Fact>
            </Facts>
            <div className="mt-3 flex flex-wrap gap-2">
              {canWrite && <MovementButton id={session.id} />}
              <Button asChild variant="outline"><Link href={`/cobros/caja/${session.id}`}>Ver movimientos</Link></Button>
            </div>
          </Section>
          {canWrite && (
            <Section title={several ? `Hacer el corte de ${name}` : 'Hacer el corte'}>
              <CloseCashForm id={session.id} expected={session.cash} />
              <p className="mt-3 text-xs text-muted-foreground">Una caja cerrada ya no se puede cambiar.</p>
            </Section>
          )}
        </div>
      ) : (
        <Section key={id} title={several ? name : 'Caja cerrada'} action={several && <span className="text-xs text-muted-foreground">Cerrada</span>} className="md:w-[calc(50%-1.25rem)]">
          {canWrite ? <OpenCashForm branchId={id} /> : !several && <p className="text-muted-foreground">Nadie la ha abierto.</p>}
        </Section>
      )))}

      <Section title="Cortes anteriores">
        {overview.history.length === 0 ? <p className="text-muted-foreground">Aún no hay cortes.</p> : (
          <div className="@container">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-0">Cierre</TableHead>
                  {several && <TableHead className="hidden sm:table-cell">Sucursal</TableHead>}
                  <TableHead className="hidden sm:table-cell">Cerró</TableHead>
                  <TableHead className="text-right">Contado</TableHead>
                  <TableHead className="pr-0 text-right">Resultado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.history.map((session) => (
                  <TableRow key={session.id} className="hover:bg-transparent">
                    <TableCell className="relative pl-0 whitespace-normal tabular-nums"><RowLink href={`/cobros/caja/${session.id}`}>{formatDateTime(session.closedAt!, timeZone)}</RowLink></TableCell>
                    {several && <TableCell className="hidden whitespace-normal wrap-anywhere sm:table-cell">{session.branch.name}</TableCell>}
                    <TableCell className="hidden whitespace-normal wrap-anywhere sm:table-cell">{session.closedBy?.firstName} {session.closedBy?.lastName}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPrice(session.countedAmount!)}</TableCell>
                    <TableCell className="pr-0 text-right whitespace-normal tabular-nums">{differenceText(session.difference!, formatPrice)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>
    </div>
  );
}
