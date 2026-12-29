import Link from 'next/link';
import { ChargeStatusChip } from '@/components/charge-status';
import { QuoteStatusChip } from '@/components/quote-status';
import { localDateOf } from '@/lib/agenda';
import { formatFolio } from '@/lib/documents';
import { formatDate } from '@/lib/patients';
import type { QuoteSummary } from '@/lib/quotes';
import { formatPrice } from '@/lib/services';

/** Presupuestos de un paciente. */
export function QuoteList({ quotes, timeZone }: { quotes: QuoteSummary[]; timeZone: string }) {
  return (
    <ul className="flex flex-col divide-y">
      {quotes.map((quote) => (
        <li key={quote.id}>
          <Link href={`/presupuestos/${quote.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
            <span className="min-w-0 wrap-anywhere">
              <span className="line-clamp-2">{quote.concept}</span>
              <span className="block text-muted-foreground tabular-nums">
                {formatFolio(quote.folio)} · {formatDate(localDateOf(quote.createdAt, timeZone))}{quote.status === 'PENDING' && ` · vigente hasta el ${formatDate(quote.validUntil)}`}
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-2 tabular-nums">
              {quote.charge?.status === 'PARTIAL' && <span className="text-muted-foreground">Falta {formatPrice(quote.charge.balance)} de</span>}
              {formatPrice(quote.total)} <QuoteStatusChip status={quote.status} />{quote.charge && <ChargeStatusChip status={quote.charge.status} />}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
