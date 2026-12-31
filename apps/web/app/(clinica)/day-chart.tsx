'use client';

import { useId, useState } from 'react';
import { ticksBetween } from '@/lib/chart';
import { formatPrice, formatShortPrice } from '@/lib/services';
import { cn } from '@/lib/utils';

export interface ChartSeries {
  title:  string;
  /** Su pestaña, si hay varias */
  tab:    string;
  kind:   'money' | 'appointments';
  /** Un punto por día: se compara con el de una semana antes */
  byWeek?: boolean;
  /** `now`: el día o la hora en curso: su punto va más grande */
  points: { label: string; /** Cómo se dice al señalarlo: `el 7 dic`, `a las 9:00` */ when: string; value: number; now?: boolean }[];
}

const count = (value: number) => `${value.toLocaleString('es-MX')} ${value === 1 ? 'cita' : 'citas'}`;

/** Días que se comparan: contra el mismo día de la semana anterior, porque un domingo no se parece a un lunes. */
const WEEK = 7;
/** Qué parte del alto ocupa la línea; el resto es del recuadro. */
const PLOT = 0.7;

/** La gráfica del inicio: una línea azul con su área. Un punto marca lo de ahora o lo que se señala, con su cifra arriba. */
export function DayChart({ series }: { series: ChartSeries[] }) {
  const [shown, setShown] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const fill = useId();
  const { title, kind, points, byWeek } = series[shown] ?? series[0];
  const format  = kind === 'money' ? formatPrice : count;
  const values  = points.map(({ value }) => value);
  // Con pocas citas, el eje va de una en una
  const ticks   = ticksBetween(Math.min(...values, 0), Math.max(...values, kind === 'money' ? 100 : 4), { whole: kind === 'appointments' });
  const low     = ticks[0], high = ticks[ticks.length - 1];
  const at      = (value: number) => ((value - low) / (high - low)) * 100;
  const total   = values.reduce((sum, value) => sum + value, 0);
  // Unas cuantas etiquetas; las que quedarían pegadas a la de ahora no se escriben
  const step    = Math.ceil(points.length / 5), current = points.findIndex(({ now }) => now);
  const x       = (index: number) => ((index + 0.5) / points.length) * 100;
  const line    = points.map(({ value }, index) => `${x(index)},${100 - at(value)}`).join(' ');
  const area    = `${x(0)},${100 - at(0)} ${line} ${x(points.length - 1)},${100 - at(0)}`;
  const labeled = (index: number) => index === current || (index % step === 0 && (current < 0 || Math.abs(index - current) >= step * 0.6));
  // Sin señalar nada, se marca lo de ahora; fuera del horario de hoy, lo último
  const marked  = hover ?? (current < 0 ? points.length - 1 : current);
  const point   = points[marked];
  const before  = byWeek ? points[marked - WEEK] : undefined;
  const change  = before && before.value > 0 ? Math.round(((point.value - before.value) / before.value) * 100) : null;

  return (
    <section aria-labelledby="grafica">
      <div className="mb-2.5 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="grafica" className="font-semibold">{title} <span className="ml-1 font-normal text-muted-foreground tabular-nums">{format(total)} en total</span></h2>
        {series.length > 1 && (
          <div role="group" aria-label="Qué mostrar en la gráfica" className="flex gap-0.5 rounded-lg bg-secondary p-0.5 text-xs font-medium">
            {series.map(({ tab }, index) => (
              <button key={tab} type="button" aria-pressed={index === shown} onClick={() => { setShown(index); setHover(null); }}
                className={cn('h-7 rounded-md px-3 text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-9', index === shown && 'bg-card text-foreground shadow-xs dark:bg-input')}>{tab}</button>
            ))}
          </div>
        )}
      </div>
      <div className="pt-1">
        <div aria-hidden className="relative h-60 text-xs text-muted-foreground tabular-nums" onPointerLeave={({ pointerType }) => pointerType === 'mouse' && setHover(null)}>
          {/* Arriba queda libre el lugar del recuadro, para que nunca tape la línea */}
          {ticks.map((tick) => (
            <span key={tick} className="absolute left-0 translate-y-1/2" style={{ bottom: `${at(tick) * PLOT}%` }}>{kind === 'money' ? formatShortPrice(tick) : tick}</span>
          ))}
          <div className="absolute inset-y-0 right-0 left-12">
            <div className="absolute top-0 rounded-xl bg-muted px-3.5 py-2 whitespace-nowrap" style={{ left: `${x(marked)}%`, transform: `translateX(-${x(marked)}%)` }}>
              <p className="flex items-center gap-2 text-lg leading-6 font-semibold text-foreground">
                {format(point.value)}
                {change !== null && <span className="rounded-full bg-brand/10 px-2 text-xs leading-5 font-medium text-brand">{change > 0 && '+'}{change.toLocaleString('es-MX')} %</span>}
              </p>
              <p className="first-letter:uppercase">{point.when}{change !== null && before && `, vs. ${before.label}`}</p>
            </div>
            <div className="absolute inset-x-0 bottom-0 flex" style={{ height: `${PLOT * 100}%` }}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible text-brand">
                <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity={0.22} /><stop offset="1" stopColor="currentColor" stopOpacity={0} />
                </linearGradient>
                <polygon points={area} fill={`url(#${fill})`} />
                <polyline points={line} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </svg>
              <div className="pointer-events-none absolute border-l-[1.5px] border-brand" style={{ left: `${x(marked)}%`, bottom: `${at(Math.min(point.value, 0))}%`, height: `${(Math.abs(point.value) / (high - low)) * 100}%`, transform: 'translateX(-50%)' }} />
              <div className="pointer-events-none absolute size-3.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-brand" style={{ left: `${x(marked)}%`, bottom: `${at(point.value)}%` }} />
              {points.map(({ label }, index) => (
                <div key={label} onPointerEnter={() => setHover(index)} className="relative min-w-0 flex-1">
                  {labeled(index) && <span className="absolute top-full left-1/2 mt-2.5 -translate-x-1/2 whitespace-nowrap">{label}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div aria-hidden className="h-7" />
        <table className="sr-only">
          <caption>{title}: {format(total)} en total</caption>
          <tbody>{points.map(({ label, value }) => <tr key={label}><th scope="row">{label}</th><td>{format(value)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
