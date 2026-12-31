import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Renglón de una cuenta: qué es y cuánto. Van dentro de un `dl`. */
export function AccountLine({ label, amount, note, strong }: { label: ReactNode; amount: string; note?: ReactNode; strong?: boolean }) {
  return (
    <div className={cn('flex min-h-9 items-center justify-between gap-4 border-b py-2', strong && 'font-semibold')}>
      <dt className="min-w-0 wrap-anywhere">
        {label}
        {note && <span className="block text-xs font-normal text-muted-foreground">{note}</span>}
      </dt>
      <dd className="shrink-0 tabular-nums">{amount}</dd>
    </div>
  );
}
