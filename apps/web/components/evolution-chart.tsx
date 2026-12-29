'use client';

import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatTime, localDateOf } from '@/lib/agenda';
import { formatNumber, measureText, measureTicks, type Measure } from '@/lib/evolution';
import { formatDate } from '@/lib/patients';
import { cn } from '@/lib/utils';

const LINES = [
  { stroke: 'stroke-foreground', fill: 'bg-foreground' },
  { stroke: 'stroke-chart-3',    fill: 'bg-chart-3' },
];
/** Con más, los puntos se encimarían sobre la línea */
const MAX_DOTS = 40;
/** Lo que ocupa una fecha, en porcentaje del ancho: con menos separación se encimarían */
const LABEL_GAP = 15;
const DAY = 86_400_000;

/**
 * Mediciones en el tiempo: la separación entre puntos es la de sus fechas y la cifra va junto a cada uno mientras quepa; la
 * última, siempre. El cursor, el dedo o las flechas muestran las demás; quien la usa las pone también en una tabla.
 */
export function EvolutionChart({ measure, timeZone }: { measure: Measure; timeZone: string }) {
  const [active, setActive] = useState<number | null>(null);
  const { points, lines, label } = measure;
  const ticks = measureTicks(measure);
  const low = ticks[0], top = ticks[ticks.length - 1];
  const start = Date.parse(points[0].at), span = Date.parse(points[points.length - 1].at) - start;
  const xs = points.map(({ at }, index) => (span > 0 ? ((Date.parse(at) - start) / span) * 100 : (index / (points.length - 1)) * 100));
  const y  = (value: number) => ((top - value) / (top - low)) * 100;

  const day = (index: number) => formatDate(localDateOf(points[index].at, timeZone));
  // `15 jul`; si abarca más de un año, `jul 2025`; si todo fue el mismo día, la hora
  const dateLabel = (index: number) => {
    if (span < DAY) return formatTime(points[index].at, timeZone);
    const [date, month, year] = day(index).split(' ');
    return span > 330 * DAY ? `${month} ${year}` : `${date} ${month}`;
  };
  // De la última hacia atrás, las que caben sin encimarse
  const labelled = new Set<number>();
  for (let index = points.length - 1, edge = Infinity; index >= 0; index--) {
    if (edge - xs[index] < LABEL_GAP) continue;
    labelled.add(index);
    edge = xs[index];
  }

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
    <figure className="min-w-0 rounded-xl bg-muted px-4 py-3">
      {lines.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {lines.map((name, index) => (
            <li key={name} className="flex items-center gap-1.5"><span aria-hidden className={cn('h-0.5 w-4 rounded-full', LINES[index].fill)} />{name}</li>
          ))}
        </ul>
      )}
      <div tabIndex={0} role="group" aria-label={`Gráfica de ${label}: ${points.length} mediciones, del ${day(0)} al ${day(points.length - 1)}. Usa las flechas para recorrerlas.`}
        onKeyDown={move} onFocus={() => setActive((current) => current ?? points.length - 1)} onBlur={() => setActive(null)}
        className="rounded-lg px-6 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="touch-pan-y border-b py-6.5" onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={() => setActive(null)}>
          <div className={cn('relative', lines.length > 1 ? 'h-28' : 'h-20')}>
            {active !== null && <div aria-hidden className="absolute inset-y-0 w-px bg-muted-foreground/50" style={{ left: `${xs[active]}%` }} />}
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              {points[0].values.map((_, line) => (
                <polyline key={line} points={points.map(({ values }, index) => `${xs[index]},${y(values[line])}`).join(' ')} fill="none"
                  className={LINES[line].stroke} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
            {points.map(({ values }, index) => {
              const isLast = index === points.length - 1;
              return values.map((value, line) => (
                <span key={`${index}.${line}`} aria-hidden style={{ left: `${xs[index]}%`, top: `${y(value)}%` }} className="absolute">
                  {(points.length <= MAX_DOTS || index === active || isLast) && (
                    <span className={cn('absolute -translate-1/2 rounded-full', index === active || (isLast && line === 0) ? 'size-2' : 'size-1.5', LINES[line].fill, isLast && line === 0 && 'bg-brand')} />
                  )}
                  {/* La segunda línea va debajo de la primera: sus cifras, también */}
                  {labelled.has(index) && active === null && (
                    <span className={cn('absolute -translate-x-1/2 text-xs leading-4 whitespace-nowrap tabular-nums', line === 0 ? 'bottom-1.5' : 'top-1.5', isLast && line === 0 ? 'font-semibold text-brand' : 'text-muted-foreground')}>{formatNumber(value)}</span>
                  )}
                </span>
              ));
            })}
            {active !== null && (
              <p aria-live="polite" style={{ left: `${xs[active]}%` }}
                className={cn('pointer-events-none absolute -top-4 z-10 rounded-lg border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm', xs[active] > 50 ? '-ml-3 -translate-x-full' : 'ml-3')}>
                <span className="block font-medium text-foreground tabular-nums">{measureText(measure, points[active])}</span>
                <span className="text-muted-foreground tabular-nums">{day(active)}{span < DAY && `, ${formatTime(points[active].at, timeZone)}`}</span>
              </p>
            )}
          </div>
        </div>
        <div aria-hidden className="relative mt-2 h-4 text-xs text-muted-foreground tabular-nums">
          {[...labelled].map((index) => <span key={index} style={{ left: `${xs[index]}%` }} className="absolute -translate-x-1/2 whitespace-nowrap">{dateLabel(index)}</span>)}
        </div>
      </div>
    </figure>
  );
}
