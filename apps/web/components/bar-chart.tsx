'use client';

import { useState } from 'react';
import { ticksBetween } from '@/lib/chart';
import { formatPrice, formatShortPrice } from '@/lib/services';
import { cn } from '@/lib/utils';

const NOUNS = { appointments: ['cita', 'citas'], encounters: ['consulta', 'consultas'] };

interface Props {
  /** Qué muestra, para lectores de pantalla y el encabezado de la tabla */
  label: string;
  kind:  'money' | keyof typeof NOUNS;
  /** `when`: cómo se dice al señalarla, `el 7 dic`; `now`: el día o el mes en curso */
  bars:  { label: string; when: string; value: number; now?: boolean }[];
  /** Junto al total: `, sin canceladas` */
  note?: string;
}

/** Barras de una sola serie. Arriba, el total o lo que se señala; un valor negativo baja de la línea base. */
export function BarChart({ label, kind, bars, note }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const format = kind === 'money' ? formatPrice : (value: number) => `${value.toLocaleString('es-MX')} ${NOUNS[kind][value === 1 ? 0 : 1]}`;
  const values = bars.map(({ value }) => value);
  const ticks  = ticksBetween(Math.min(...values, 0), Math.max(...values, kind === 'money' ? 100 : 2), { parts: 3, whole: kind !== 'money' });
  const low    = ticks[0], high = ticks[ticks.length - 1];
  const at     = (value: number) => ((value - low) / (high - low)) * 100;
  const names  = ticks.map((tick) => (kind === 'money' ? formatShortPrice(tick) : String(tick)));
  // Las etiquetas del eje no deben tapar la primera barra
  const gutter = names.some((name) => name.length > 7) ? 'left-16' : 'left-12';
  // Por semana si son muchos días; lo que quedaría pegado a lo de ahora no se escribe
  const step    = bars.length > 14 ? 7 : bars.length > 7 && bars[0].label.length > 3 ? 2 : 1;
  const current = bars.findIndex(({ now }) => now);
  const labeled = (index: number) => index === current || (index % step === 0 && (current < 0 || step === 1 || Math.abs(index - current) >= step * 0.6));

  return (
    <div className="rounded-xl bg-muted px-4 pt-3.5 pb-3">
      <p className="mb-4.5">
        <span className="font-semibold tabular-nums">{format(hover === null ? values.reduce((sum, value) => sum + value, 0) : bars[hover].value)}</span>{' '}
        <span className="text-muted-foreground">{hover === null ? `en total${note ?? ''}` : bars[hover].when}</span>
      </p>
      <div aria-hidden className="relative mb-6.5 h-43 text-xs text-muted-foreground tabular-nums" onPointerLeave={({ pointerType }) => pointerType === 'mouse' && setHover(null)}>
        {ticks.map((tick, index) => (
          <div key={tick} className={cn('absolute inset-x-0 border-t', tick === 0 && `${gutter} border-input`)} style={{ bottom: `${at(tick)}%` }}>
            {tick !== 0 && <span className="absolute left-0 -translate-y-1/2 bg-muted pr-1.5">{names[index]}</span>}
          </div>
        ))}
        <div className={cn('absolute inset-y-0 right-0 flex', gutter)}>
          {bars.map((bar, index) => (
            <div key={bar.label} onPointerEnter={() => setHover(index)} className="relative min-w-0 flex-1">
              <div className={cn('absolute left-1/2 w-[62%] max-w-4 -translate-x-1/2 transition-colors duration-150 print:[print-color-adjust:exact]', bar.value < 0 ? 'rounded-b-[3px]' : 'rounded-t-[3px]',
                bar.now ? 'bg-brand' : hover === null || hover === index ? 'bg-primary' : 'bg-primary/35')}
                style={{ bottom: `${at(Math.min(bar.value, 0))}%`, height: `${(Math.abs(bar.value) / (high - low)) * 100}%` }} />
              {labeled(index) && <span className="absolute top-full left-1/2 mt-1.5 -translate-x-1/2 whitespace-nowrap">{bar.label}</span>}
            </div>
          ))}
        </div>
      </div>
      <details className="text-xs">
        <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:py-2 print:hidden">Ver en tabla</summary>
        <table className="mt-2 w-full tabular-nums">
          <caption className="sr-only">{label}</caption>
          <tbody>{bars.map((bar) => <tr key={bar.label} className="border-t"><th scope="row" className="py-1.5 text-left font-normal">{bar.label}</th><td className="py-1.5 text-right">{format(bar.value)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
