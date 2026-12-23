import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { capitalize, formatLongDate, formatMonth, monthDays, shiftMonth, WEEK_DAYS } from '@/lib/agenda';
import { cn } from '@/lib/utils';

interface Props {
  /** Mes que se muestra, `AAAA-MM` */
  month:    string;
  today:    string;
  /** Días que se ven en el calendario grande: uno, o la semana completa */
  visible:  string[];
  selected: string;
  counts:   Map<string, number>;
  hrefOf:   (changes: Record<string, string>) => string;
}

/** Mes para saltar a un día; el punto marca los que tienen citas. Cambiar de mes aquí no mueve la agenda. */
export function MiniCalendar({ month, today, visible, selected, counts, hrefOf }: Props) {
  const arrow = (months: number, label: string, icon: React.ReactNode) => (
    <Button asChild variant="ghost" size="icon-sm" aria-label={label}>
      <Link href={hrefOf({ mes: shiftMonth(`${month}-01`, months).slice(0, 7) })} scroll={false}>{icon}</Link>
    </Button>
  );
  return (
    <section aria-label="Elegir día" className="rounded-2xl border bg-card p-4">
      <div className="mb-2 flex items-center justify-between">
        {arrow(-1, 'Mes anterior', <ChevronLeftIcon />)}
        <h2 className="text-sm font-medium">{capitalize(formatMonth(month))}</h2>
        {arrow(1, 'Mes siguiente', <ChevronRightIcon />)}
      </div>
      <div className="grid grid-cols-7 text-center text-sm">
        {WEEK_DAYS.map((day) => <span key={day.label} aria-hidden className="pb-1.5 text-xs text-muted-foreground">{day.short.slice(0, 2)}</span>)}
        {monthDays(month).map((day) => {
          const count = counts.get(day) ?? 0;
          const inWeek = visible.length > 1 && visible.includes(day);
          return (
            <Link key={day} href={hrefOf({ fecha: day })} scroll={false}
              aria-label={`${formatLongDate(day)}${count > 0 ? `, ${count} cita${count === 1 ? '' : 's'}` : ''}`}
              aria-current={day === selected ? 'date' : undefined}
              className={cn(
                'group flex h-9 items-center justify-center outline-none',
                inWeek && 'bg-muted', inWeek && day === visible[0] && 'rounded-l-lg', inWeek && day === visible.at(-1) && 'rounded-r-lg',
              )}>
              <span className={cn(
                'relative flex size-8 items-center justify-center rounded-full tabular-nums transition-colors duration-150 group-hover:bg-sidebar-accent group-focus-visible:ring-2 group-focus-visible:ring-ring',
                day.slice(0, 7) !== month && 'text-subtle-foreground',
                day === today && 'font-semibold text-primary',
                day === selected && 'bg-primary font-medium text-primary-foreground group-hover:bg-primary/85',
              )}>
                {Number(day.slice(8))}
                {count > 0 && <span aria-hidden className="absolute bottom-0.5 size-1 rounded-full bg-current" />}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
