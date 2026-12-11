import Link from 'next/link';
import { BILLING_WRITE_ROLES, hasRole } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/agenda';
import { differenceText, type CashOverview } from '@/lib/billing';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { loadBilling } from '../load';
import { OpenCashForm } from './cash-forms';

export default async function CashPage() {
  const [me, overview] = await Promise.all([getMe(), loadBilling<CashOverview>('/cash-sessions')]);
  if (!overview) return null;
  const timeZone = me.tenant.timezone;
  const canWrite = hasRole(me.user.role, BILLING_WRITE_ROLES);

  return (
    <>
      <PageHeader title="Caja" description="Para cobrar en efectivo, la caja de la sucursal debe estar abierta." />
      <div className="flex flex-col gap-4">
        {overview.branches.map(({ id, name, session }) => (
          <Card key={id}>
            <CardHeader><CardTitle>{overview.branches.length > 1 ? name : session ? 'Caja abierta' : 'Caja cerrada'}</CardTitle></CardHeader>
            <CardContent>
              {session ? (
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <p>Abierta desde el {formatDateTime(session.openedAt, timeZone)} por {session.openedBy.firstName} {session.openedBy.lastName}</p>
                  <Button asChild><Link href={`/cobros/caja/${session.id}`}>Ver caja</Link></Button>
                </div>
              ) : canWrite ? <OpenCashForm branchId={id} /> : <p className="text-sm text-muted-foreground">Cerrada.</p>}
            </CardContent>
          </Card>
        ))}

        <Card>
          <CardHeader><CardTitle>Cortes anteriores</CardTitle></CardHeader>
          <CardContent>
            {overview.history.length === 0 ? <p className="text-sm text-muted-foreground">Aún no hay cortes.</p> : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cierre</TableHead>
                    {overview.branches.length > 1 && <TableHead className="hidden sm:table-cell">Sucursal</TableHead>}
                    <TableHead className="hidden sm:table-cell">Cerró</TableHead>
                    <TableHead className="text-right">Contado</TableHead>
                    <TableHead className="text-right">Resultado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.history.map((session) => (
                    <TableRow key={session.id}>
                      <TableCell><Link href={`/cobros/caja/${session.id}`} className="font-medium text-primary tabular-nums hover:underline">{formatDateTime(session.closedAt!, timeZone)}</Link></TableCell>
                      {overview.branches.length > 1 && <TableCell className="hidden sm:table-cell">{session.branch.name}</TableCell>}
                      <TableCell className="hidden sm:table-cell">{session.closedBy?.firstName} {session.closedBy?.lastName}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatPrice(session.countedAmount!)}</TableCell>
                      <TableCell className="text-right tabular-nums">{differenceText(session.difference!, formatPrice)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
