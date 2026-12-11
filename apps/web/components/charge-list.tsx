import Link from 'next/link';
import { ChargeStatusChip } from '@/components/charge-status';
import { formatDateTime } from '@/lib/agenda';
import type { ChargeSummary } from '@/lib/billing';
import { formatPrice } from '@/lib/services';

/** Cobros de un paciente o de una cita. */
export function ChargeList({ charges, timeZone }: { charges: ChargeSummary[]; timeZone: string }) {
  return (
    <ul className="flex flex-col divide-y">
      {charges.map((charge) => (
        <li key={charge.id}>
          <Link href={`/cobros/${charge.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
            <span className="min-w-0">
              {charge.concept}
              <span className="text-muted-foreground"> · {formatDateTime(charge.createdAt, timeZone)}</span>
            </span>
            <span className="flex flex-wrap items-center gap-2 tabular-nums">
              {charge.status === 'PARTIAL' && <span className="text-muted-foreground">Debe {formatPrice(charge.balance)} de</span>}
              {formatPrice(charge.total)} <ChargeStatusChip status={charge.status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
