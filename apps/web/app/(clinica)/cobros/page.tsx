import Link from 'next/link';
import { BILLING_READ_ROLES, BILLING_WRITE_ROLES, hasRole } from '@medicalos/types';
import { ChargeQuoteButton } from '@/components/charge-quote-button';
import { ChargeStatusChip } from '@/components/charge-status';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import type { ChargeSummary } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import type { QuoteToCharge } from '@/lib/quotes';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';

export default async function ChargesPage(props: PageProps<'/cobros'>) {
  const [{ ver }, me] = await Promise.all([props.searchParams, getMe()]);
  if (!hasRole(me.user.role, BILLING_READ_ROLES)) return null; // El layout ya avisa
  const all = ver === 'todos';
  const canCharge = hasRole(me.user.role, BILLING_WRITE_ROLES);
  const [charges, quotes] = await Promise.all([
    apiFetch<ChargeSummary[]>(`/charges${all ? '' : '?status=pending'}`),
    canCharge && !all ? apiFetch<QuoteToCharge[]>('/quotes/to-charge') : [],
  ]);
  const owed = charges.reduce((sum, charge) => sum + Number(charge.balance), 0);

  return (
    <>
      <PageHeader
        title="Cobros"
        description={!all && charges.length > 0 ? `Por cobrar: ${formatPrice(owed)}` : undefined}
        actions={canCharge && <Button asChild><Link href="/cobros/nuevo">Nuevo cobro</Link></Button>}
      />
      <nav aria-label="Filtrar cobros" className="mb-4 inline-flex gap-1 text-sm">
        {[{ href: '/cobros', label: 'Por cobrar', active: !all }, { href: '/cobros?ver=todos', label: 'Todos', active: all }].map(({ href, label, active }) => (
          <Link key={href} href={href} aria-current={active ? 'page' : undefined}
            className={cn('rounded-lg px-4 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
              active && 'bg-accent font-medium text-accent-foreground hover:text-accent-foreground')}>
            {label}
          </Link>
        ))}
      </nav>
      {quotes.length > 0 && (
        <Card className="mb-4">
          <CardHeader><CardTitle>Presupuestos aceptados sin cobrar</CardTitle></CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y text-sm">
              {quotes.map((quote) => {
                const name = `${quote.patient.firstName} ${quote.patient.lastName}`;
                return (
                  <li key={quote.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0 wrap-anywhere">
                      <Link href={`/presupuestos/${quote.id}`} className="font-medium text-primary hover:underline">{name}</Link>
                      <span className="block text-muted-foreground tabular-nums">Presupuesto {formatFolio(quote.folio)} · {quote.concept}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-3 tabular-nums">
                      {formatPrice(quote.total)}
                      <ChargeQuoteButton id={quote.id} label={`Cobrar el presupuesto ${formatFolio(quote.folio)} de ${name}`} variant="outline" size="sm" />
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}
      <Card className="py-0">
        {charges.length === 0 ? (
          <p className="px-4 py-12 text-center text-muted-foreground">{all ? 'Aún no hay cobros.' : 'No hay cobros pendientes.'}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Paciente</TableHead>
                <TableHead className="hidden sm:table-cell">Concepto</TableHead>
                <TableHead className="hidden md:table-cell">Fecha</TableHead>
                <TableHead className={cn('text-right', !all && 'hidden sm:table-cell')}>Total</TableHead>
                <TableHead className={cn('text-right', all && 'hidden sm:table-cell')}>Debe</TableHead>
                <TableHead className="pr-4">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {charges.map((charge) => (
                <TableRow key={charge.id}>
                  <TableCell className="pl-4">
                    <Link href={`/cobros/${charge.id}`} className="font-medium text-primary hover:underline">{charge.patient.firstName} {charge.patient.lastName}</Link>
                  </TableCell>
                  <TableCell className="hidden max-w-64 truncate sm:table-cell">{charge.concept}</TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">{formatDateTime(charge.createdAt, me.tenant.timezone)}</TableCell>
                  <TableCell className={cn('text-right tabular-nums', !all && 'hidden sm:table-cell')}>{formatPrice(charge.total)}</TableCell>
                  <TableCell className={cn('text-right tabular-nums', all && 'hidden sm:table-cell')}>{formatPrice(charge.balance)}</TableCell>
                  <TableCell className="pr-4"><ChargeStatusChip status={charge.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
