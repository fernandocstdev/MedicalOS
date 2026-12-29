'use client';

import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatTime, localDateOf } from '@/lib/agenda';
import { formatNumber, measureText, measureTicks, type Measure } from '@/lib/evolution';
import { formatDate } from '@/lib/patients';
import { cn } from '@/lib/utils';

/** Un gris más oscuro en modo oscuro: el de `chart-2` se confunde ahí con el azul. */
const LINES = [
  { stroke: 'stroke-primary',                      fill: 'bg-primary' },
  { stroke: 'stroke-chart-2 dark:stroke-chart-3',  fill: 'bg-chart-2 dark:bg-chart-3' },
];
/** Con más, los puntos se encimarían sobre la línea */
const MAX_DOTS = 40;
const DAY = 86_400_000;

/**
 * Mediciones en el tiempo: la separación entre puntos es la de sus fechas. El cursor, el dedo o las flechas muestran cada
 * una; quien la usa pone las cifras también en una tabla.
 */
export function EvolutionChart({ measure, timeZone }: { measure: Measure; timeZone: string }) {
  const [active, setActive] = useState<number | null>(null);
  const { points, lines, label } = measure;
  const ticks = measureTicks(measure);
  const low = ticks[0], top = ticks[ticks.length - 1];
  const start = Date.parse(points[0].at), span = Date.parse(points[points.length - 1].at) - start;
  const xs = points.map(({ at }, index) => (span > 0 ? ((Date.parse(at) - start) / span) * 100 : (index / (points.length - 1)) * 100));
  const y  = (value: number) => ((top - value) / (top - low)) * 100;

  const day       = (index: number) => formatDate(localDateOf(points[index].at, timeZone));
  const dateLabel = (index: number) => (span < DAY ? formatTime(points[index].at, timeZone) : day(index));
  // El primero, el último y, si cabe, el más cercano al centro
  const middle = xs.map((x, index) => ({ x, index })).filter(({ x }) => x >= 40 && x <= 60).sort((a, b) => Math.abs(a.x - 50) - Math.abs(b.x - 50))[0];
  const dates  = [0, ...(middle ? [middle.index] : []), points.length - 1];

  const nearest = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - left) / width) * 100;
    setActive(xs.reduce((best, value, index) => (Math.abs(value - x) < Math.abs(xs[best] - x) ? index : best), 0));
  };
  const move = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((current) => Math.min(points.length - 1, Math.max(0, (current ?? points.length - 1) + step)));
  };

  return (
    <figure className="min-w-0">
      {lines.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {lines.map((name, index) => (
            <li key={name} className="flex items-center gap-1.5"><span aria-hidden className={cn('h-0.5 w-4 rounded-full', LINES[index].fill)} />{name}</li>
          ))}
        </ul>
      )}
      <div tabIndex={0} role="group" aria-label={`Gráfica de ${label}: ${points.length} mediciones, del ${day(0)} al ${day(points.length - 1)}. Usa las flechas para recorrerlas.`}
        onKeyDown={move} onFocus={() => setActive((current) => current ?? points.length - 1)} onBlur={() => setActive(null)}
        className="rounded-lg py-2 pr-2 pl-11 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <div className="relative h-52 touch-pan-y" onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={() => setActive(null)}>
          {ticks.map((tick) => (
            <div key={tick} aria-hidden className="absolute inset-x-0 border-t" style={{ top: `${y(tick)}%` }}>
              <span className="absolute -top-2 right-full mr-2 text-xs leading-4 whitespace-nowrap text-muted-foreground tabular-nums">{formatNumber(tick)}</span>
            </div>
          ))}
          {active !== null && <div aria-hidden className="absolute inset-y-0 w-px bg-muted-foreground/50" style={{ left: `${xs[active]}%` }} />}
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {points[0].values.map((_, line) => (
              <polyline key={line} points={points.map(({ values }, index) => `${xs[index]},${y(values[line])}`).join(' ')} fill="none"
                className={LINES[line].stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {points.map(({ values }, index) => (points.length <= MAX_DOTS || index === active || index === points.length - 1) && values.map((value, line) => (
            <span key={`${index}.${line}`} aria-hidden style={{ left: `${xs[index]}%`, top: `${y(value)}%` }}
              className={cn('absolute -translate-1/2 rounded-full ring-2 ring-card', index === active ? 'size-2.5' : 'size-2', LINES[line].fill)} />
          )))}
          {active !== null && (
            <p aria-live="polite" style={{ left: `${xs[active]}%` }}
              className={cn('pointer-events-none absolute -top-2 z-10 rounded-lg border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm', xs[active] > 50 ? '-ml-3 -translate-x-full' : 'ml-3')}>
              <span className="block font-medium text-foreground tabular-nums">{measureText(measure, points[active])}</span>
              <span className="text-muted-foreground tabular-nums">{day(active)}{span < DAY && `, ${formatTime(points[active].at, timeZone)}`}</span>
            </p>
          )}
        </div>
        <div aria-hidden className="relative mt-2 h-4 text-xs text-muted-foreground tabular-nums">
          {dates.map((index, position) => (
            <span key={index} style={position > 0 && position < dates.length - 1 ? { left: `${xs[index]}%` } : undefined}
              className={cn('absolute whitespace-nowrap', position === 0 ? 'left-0' : position === dates.length - 1 ? 'right-0' : '-translate-x-1/2')}>{dateLabel(index)}</span>
          ))}
        </div>
      </div>
    </figure>
  );
}
