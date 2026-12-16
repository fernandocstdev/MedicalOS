import { WEEK_DAYS } from '@/lib/agenda';
import type { ActivityReport } from '@/lib/reports';
import { cn } from '@/lib/utils';

/** De menos a más: un solo tono, en pasos. El primero es "sin citas". */
const LEVELS = ['bg-muted', 'bg-primary/20', 'bg-primary/45', 'bg-primary/70', 'bg-primary'];

const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** Citas por día de la semana y hora. Cada celda dice su cifra al pasar el cursor y a los lectores de pantalla. */
export function HourHeatmap({ cells }: { cells: ActivityReport['byHour'] }) {
  const max   = Math.max(...cells.map(({ appointments }) => appointments));
  const hours = cells.map(({ hour }) => hour);
  const first = Math.min(...hours);
  const rows  = Array.from({ length: Math.max(...hours) - first + 1 }, (_, index) => first + index);
  // WEEK_DAYS ya va de lunes a domingo
  const countAt = (day: number, hour: number) => cells.find((cell) => cell.weekday === day + 1 && cell.hour === hour)?.appointments ?? 0;

  return (
    <div>
      <table className="w-full table-fixed border-separate border-spacing-1 text-xs">
        <caption className="sr-only">Citas por día de la semana y hora de inicio</caption>
        <thead>
          <tr>
            <td className="w-11" />
            {WEEK_DAYS.map(({ label, short }) => <th key={label} scope="col" className="pb-1 font-normal text-muted-foreground"><span aria-hidden>{short}</span><span className="sr-only">{label}</span></th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((hour) => (
            <tr key={hour}>
              <th scope="row" className="text-left font-normal text-muted-foreground tabular-nums">{hourLabel(hour)}</th>
              {WEEK_DAYS.map(({ label }, day) => {
                const count = countAt(day, hour);
                return (
                  <td key={label} className={cn('group relative h-6 rounded-md p-0 print:[print-color-adjust:exact]', LEVELS[Math.ceil((count / max) * 4)])}>
                    <span className="sr-only">{count}</span>
                    <span aria-hidden className={cn('pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-lg border bg-popover px-2.5 py-1.5 whitespace-nowrap shadow-sm group-hover:block', day > 3 ? 'right-0' : 'left-0')}>
                      <span className="text-muted-foreground">{label} {hourLabel(hour)}</span> <span className="font-medium tabular-nums">{count} {count === 1 ? 'cita' : 'citas'}</span>
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p aria-hidden className="mt-3 flex items-center justify-end gap-1 text-xs text-muted-foreground">
        Menos {LEVELS.map((level) => <span key={level} className={cn('size-3 rounded-[4px] first:ml-1 last:mr-1', level)} />)} Más
      </p>
    </div>
  );
}
