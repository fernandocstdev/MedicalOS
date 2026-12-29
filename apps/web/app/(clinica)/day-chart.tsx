'use client';

import { useState } from 'react';
import { ticksBetween } from '@/lib/chart';
import { formatPrice, formatShortPrice } from '@/lib/services';
import { cn } from '@/lib/utils';

export interface ChartSeries {
  title:  string;
  /** Su pestaña, si hay varias */
  tab:    string;
  kind:   'money' | 'appointments';
  /** `now`: el día o la hora en curso, en azul */
  points: { label: string; /** Cómo se dice al señalarlo: `el 7 dic`, `a las 9:00` */ when: string; value: number; now?: boolean }[];
}

const count = (value: number) => `${value.toLocaleString('es-MX')} ${value === 1 ? 'cita' : 'citas'}`;

/** La gráfica del inicio: barras negras y, en azul, lo de ahora. Al señalar una, arriba se lee su cifra. */
export function DayChart({ series }: { series: ChartSeries[] }) {
  const [shown, setShown] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const { title, kind, points } = series[shown] ?? series[0];
  const format  = kind === 'money' ? formatPrice : count;
  const values  = points.map(({ value }) => value);
  // Con pocas citas, el eje va de una en una
  const ticks   = ticksBetween(Math.min(...values, 0), Math.max(...values, kind === 'money' ? 100 : 4));
  const low     = ticks[0], high = ticks[ticks.length - 1];
  const at      = (value: number) => ((value - low) / (high - low)) * 100;
  const pointed = hover === null ? undefined : points[hover];
  const total   = values.reduce((sum, value) => sum + value, 0);
  // Unas cuantas etiquetas; las que quedarían pegadas a la de ahora no se escriben
  const step    = Math.ceil(points.length / 5), current = points.findIndex(({ now }) => now);
  const labeled = (index: number) => index === current || (index % step === 0 && (current < 0 || Math.abs(index - current) >= step * 0.6));

  return (
    <section aria-labelledby="grafica">
      <div className="mb-2.5 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="grafica" className="font-semibold">{title}</h2>
        {series.length > 1 && (
          <div role="group" aria-label="Qué mostrar en la gráfica" className="flex gap-0.5 rounded-lg bg-secondary p-0.5 text-xs font-medium">
            {series.map(({ tab }, index) => (
              <button key={tab} type="button" aria-pressed={index === shown} onClick={() => { setShown(index); setHover(null); }}
                className={cn('h-7 rounded-md px-3 text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-9', index === shown && 'bg-card text-foreground shadow-xs dark:bg-input')}>{tab}</button>
            ))}
          </div>
        )}
      </div>
      <div className="rounded-xl bg-muted px-4 pt-3.5 pb-3">
        <p aria-hidden className="mb-4.5"><span className="font-semibold tabular-nums">{format(pointed ? pointed.value : total)}</span> <span className="text-muted-foreground">{pointed ? pointed.when : 'en total'}</span></p>
        <div aria-hidden className="relative h-43 text-xs text-muted-foreground tabular-nums" onPointerLeave={({ pointerType }) => pointerType === 'mouse' && setHover(null)}>
          {ticks.map((tick) => (
            <div key={tick} className={cn('absolute inset-x-0 border-t', tick === 0 && 'left-12 border-chart-4')} style={{ bottom: `${at(tick)}%` }}>
              {tick !== 0 && <span className="absolute left-0 -translate-y-1/2 bg-muted pr-1.5">{kind === 'money' ? formatShortPrice(tick) : tick}</span>}
            </div>
          ))}
          <div className="absolute inset-y-0 right-0 left-12 flex">
            {points.map(({ label, value, now }, index) => (
              <div key={label} onPointerEnter={() => setHover(index)} className="relative min-w-0 flex-1">
                <div className={cn('absolute inset-x-0 mx-auto w-3/5 max-w-4 transition-colors duration-150', value < 0 ? 'rounded-b-[3px]' : 'rounded-t-[3px]',
                  now ? 'bg-brand' : hover === null || hover === index ? 'bg-foreground' : 'bg-foreground/35')}
                  style={{ height: `${(Math.abs(value) / (high - low)) * 100}%`, bottom: `${at(Math.min(value, 0))}%` }} />
                {labeled(index) && <span className="absolute top-full left-1/2 mt-1.5 -translate-x-1/2 whitespace-nowrap">{label}</span>}
              </div>
            ))}
          </div>
        </div>
        <div aria-hidden className="h-6" />
        <table className="sr-only">
          <caption>{title}: {format(total)} en total</caption>
          <tbody>{points.map(({ label, value }) => <tr key={label}><th scope="row">{label}</th><td>{format(value)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
