import Link from 'next/link';
import { Suspense } from 'react';
import { BILLING_READ_ROLES, BILLING_WRITE_ROLES, hasRole } from '@medicalos/types';
import { ChargeQuoteButton } from '@/components/charge-quote-button';
import { Section } from '@/components/section';
import { formatShortDate } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { CHARGES_LIMIT, type ChargeSummary } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import type { QuoteToCharge } from '@/lib/quotes';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { ChargesPanel, type ChargeRow } from '../charges-panel';

/** La lista vive aquí y no en cada página: al abrir otro cobro no se vuelve a pedir ni pierde su lugar. */
export default async function ChargesLayout({ children }: LayoutProps<'/cobros'>) {
  const me = await getMe();
  if (!hasRole(me.user.role, BILLING_READ_ROLES)) return null; // El layout de la sección ya avisa
  const canCharge = hasRole(me.user.role, BILLING_WRITE_ROLES);
  const [pending, all, quotes] = await Promise.all([
    apiFetch<ChargeSummary[]>('/charges?status=pending'),
    apiFetch<ChargeSummary[]>('/charges'),
    canCharge ? apiFetch<QuoteToCharge[]>('/quotes/to-charge') : [],
  ]);
  const owed = pending.reduce((sum, charge) => sum + Number(charge.balance), 0);
  const toRow = ({ id, patient, concept, createdAt, total, balance, status }: ChargeSummary): ChargeRow => ({
    id, concept, createdAt, status, name: `${patient.firstName} ${patient.lastName}`,
    date: formatShortDate(createdAt, me.tenant.timezone), total: formatPrice(total), balance: formatPrice(balance),
  });

  return (
    <Suspense>
      <ChargesPanel pending={pending.map(toRow)} all={all.map(toRow)} limit={CHARGES_LIMIT} canCharge={canCharge}
        description={pending.length === 0 ? 'No hay cuentas por cobrar'
          : `${pending.length >= CHARGES_LIMIT ? 'Más de ' : ''}${formatPrice(owed)} por cobrar en ${pending.length} ${pending.length === 1 ? 'cuenta' : 'cuentas'}`}
        quotes={quotes.length > 0 && (
          <Section title="Presupuestos aceptados sin cobrar" className="py-3">
            <ul className="divide-y border-y">
              {quotes.map((quote) => {
                const name = `${quote.patient.firstName} ${quote.patient.lastName}`;
                return (
                  <li key={quote.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
                    <span className="min-w-0 wrap-anywhere">
                      <Link href={`/presupuestos/${quote.id}`} className="font-medium hover:underline">{name}</Link>
                      <span className="block text-xs text-muted-foreground tabular-nums">Presupuesto {formatFolio(quote.folio)} · {quote.concept}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-3 tabular-nums">
                      {formatPrice(quote.total)}
                      <ChargeQuoteButton id={quote.id} label={`Cobrar el presupuesto ${formatFolio(quote.folio)} de ${name}`} variant="outline" size="sm" />
                    </span>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}>
        {children}
      </ChargesPanel>
    </Suspense>
  );
}
