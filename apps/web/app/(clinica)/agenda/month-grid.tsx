import Link from 'next/link';
import { capitalize, formatLongDate, localDateOf, monthDays, WEEK_DAYS, type Appointment } from '@/lib/agenda';
import { cn } from '@/lib/utils';

interface Props {
  month:        string;
  today:        string;
  appointments: Appointment[];
  timeZone:     string;
  /** Vista de día de una fecha */
  dayHref:      (date: string) => string;
}

/** El mes completo: cuántas citas hay cada día, sin las canceladas. Toda la celda lleva a ese día. */
export function MonthGrid({ month, today, appointments, timeZone, dayHref }: Props) {
  const counts = new Map<string, number>();
  for (const { status, startsAt } of appointments) {
    if (status === 'CANCELLED') continue;
    const day = localDateOf(startsAt, timeZone);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div aria-hidden className="grid grid-cols-7 text-xs text-muted-foreground">
        {WEEK_DAYS.map(({ label, short }) => <span key={label} className="px-2.5 py-2">{short}</span>)}
      </div>
      <ol className="grid grid-cols-7">
        {monthDays(month).map((day) => {
          const count = counts.get(day) ?? 0;
          const total = `${count.toLocaleString('es-MX')} cita${count === 1 ? '' : 's'}`;
          return (
            <li key={day} className="min-w-0 border-t border-border/70">
              <Link href={dayHref(day)} aria-label={`${capitalize(formatLongDate(day))}, ${count > 0 ? total : 'sin citas'}`} aria-current={day === today ? 'date' : undefined}
                className="flex min-h-16 flex-col items-start gap-1.5 px-2.5 py-2 text-xs text-muted-foreground transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:min-h-29">
                <span className={cn('-ml-1.5 flex size-6 items-center justify-center rounded-full text-sm font-medium tabular-nums',
                  day === today ? 'bg-primary text-primary-foreground' : day.slice(0, 7) === month ? 'text-foreground' : 'text-subtle-foreground')}>
                  {Number(day.slice(8))}
                </span>
                {count > 0 && <span className="tabular-nums"><span className="sm:hidden">{count}</span><span className="max-sm:hidden">{total}</span></span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
