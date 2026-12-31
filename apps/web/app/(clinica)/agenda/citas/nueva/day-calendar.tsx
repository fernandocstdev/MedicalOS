'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { capitalize, formatLongDate, formatMonth, monthDays, shiftDate, shiftMonth, WEEK_DAYS } from '@/lib/agenda';
import { cn } from '@/lib/utils';

interface Props {
  value:    string;
  onChange: (date: string) => void;
  today:    string;
  /** Se puede elegir; los demás días salen apagados */
  isOpen:   (date: string) => boolean;
  /** De quién es el calendario */
  caption?: string;
}

/** Un mes para elegir el día. Con el teclado se entra una vez y las flechas recorren los días que se pueden elegir. */
export function DayCalendar({ value, onChange, today, isOpen, caption }: Props) {
  const [month, setMonth] = useState(value.slice(0, 7));
  useEffect(() => setMonth(value.slice(0, 7)), [value]);

  const days  = monthDays(month);
  const open  = days.filter((day) => day.startsWith(month) && isOpen(day));
  const entry = open.includes(value) ? value : open[0];
  const move  = (event: KeyboardEvent<HTMLButtonElement>, day: string) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!step) return;
    event.preventDefault();
    let next = shiftDate(day, step);
    while (next.startsWith(month) && !open.includes(next)) next = shiftDate(next, step);
    event.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
  };

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 aria-live="polite" className="font-semibold">{capitalize(formatMonth(month))}</h2>
          {caption && <p className="text-xs text-muted-foreground wrap-anywhere">{caption}</p>}
        </div>
        <div className="flex shrink-0">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Mes anterior" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(`${month}-01`, -1).slice(0, 7))}><ChevronLeftIcon /></Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Mes siguiente" onClick={() => setMonth(shiftMonth(`${month}-01`, 1).slice(0, 7))}><ChevronRightIcon /></Button>
        </div>
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-xs leading-7 text-muted-foreground">
        {WEEK_DAYS.map(({ label }) => <span key={label}>{label[0]}</span>)}
      </div>
      <div role="group" aria-label="Día de la cita" className="grid grid-cols-7 gap-0.5">
        {days.map((day) => {
          if (!day.startsWith(month)) return <span key={day} />;
          const selected = day === value;
          return (
            <button key={day} type="button" data-day={day} disabled={!open.includes(day)} aria-pressed={selected} aria-current={day === today ? 'date' : undefined}
              aria-label={capitalize(formatLongDate(day))} tabIndex={day === entry ? 0 : -1} onKeyDown={(event) => move(event, day)} onClick={() => onChange(day)}
              className={cn('h-9.5 rounded-lg tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-panel pointer-coarse:h-11',
                selected ? 'bg-primary font-medium text-primary-foreground' : 'hover:bg-muted disabled:pointer-events-none disabled:text-subtle-foreground disabled:opacity-55',
                day === today && !selected && 'font-semibold underline underline-offset-4')}>
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
    </section>
  );
}
