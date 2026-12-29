import { useId } from 'react';
import { axis, compactNumber } from '@/lib/chart';
import { cn } from '@/lib/utils';

interface Props {
  /** Qué muestra, para lectores de pantalla */
  label:   string;
  points:  { tick: string; value: number }[];
  /** Punto que se destaca: la hora en curso, el día de hoy */
  marker:  number;
  /** Lo que dice la etiqueta junto al punto: la cifra y qué es */
  callout: { strong: string; text: string };
  format:  (value: number) => string;
  /** Cuenta cosas enteras: el eje no lleva decimales */
  whole?:  boolean;
}

/** Curva suave que pasa por todos los puntos sin inventar subidas ni bajadas entre ellos (cúbica monótona). */
function curve(points: [number, number][]): string {
  if (points.length < 2) return '';
  const slopes = points.slice(1).map(([x, y], index) => (y - points[index][1]) / (x - points[index][0]));
  const tangents = points.map((_, index) => {
    const before = slopes[index - 1], after = slopes[index];
    if (before === undefined) return after;
    if (after === undefined) return before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points.slice(1).reduce((path, [x, y], index) => {
    const [px, py] = points[index];
    const third = (x - px) / 3;
    return `${path} C${px + third} ${py + tangents[index] * third} ${x - third} ${y - tangents[index + 1] * third} ${x} ${y}`;
  }, `M${points[0][0]} ${points[0][1]}`);
}

/** Una sola serie como curva, con un halo suave y el punto actual con su etiqueta. Al pasar el cursor, el valor de cada punto. */
export function TrendLine({ label, points, marker, callout, format, whole = false }: Props) {
  const halo  = useId();
  const marks = axis(Math.max(...points.map(({ value }) => value), whole ? 4 : 1), whole ? 1 : 0);
  const top   = marks[marks.length - 1];
  const low   = Math.min(...points.map(({ value }) => value), 0);
  const x = (index: number) => (points.length > 1 ? (index / (points.length - 1)) * 100 : 100);
  const y = (value: number) => ((top - value) / (top - low)) * 100;
  const path  = curve(points.map(({ value }, index) => [x(index), y(value)]));
  const every = Math.ceil(points.length / 7);
  const at    = { left: `${x(marker)}%`, top: `${y(points[marker].value)}%` };

  return (
    <figure role="group" aria-label={label} className="flex flex-1 flex-col">
      <div className="group/chart relative mr-3 ml-9 min-h-44 flex-1 sm:min-h-48">
        {marks.map((mark) => (
          <div key={mark} aria-hidden className="absolute inset-x-0 border-t border-dashed border-border/70" style={{ top: `${y(mark)}%` }}>
            <span className="absolute -top-2 -left-9 text-xs leading-4 text-muted-foreground whitespace-nowrap tabular-nums">{compactNumber.format(mark)}</span>
          </div>
        ))}
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-hidden">
          <defs>
            <linearGradient id={halo} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
              <stop offset="0" stopColor="var(--muted)" stopOpacity="0" />
              <stop offset="1" stopColor="var(--muted)" />
            </linearGradient>
          </defs>
          <path d={path} fill="none" stroke={`url(#${halo})`} strokeWidth="40" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={path} fill="none" stroke="var(--foreground)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span aria-hidden className="absolute size-2.5 -translate-1/2 rounded-full bg-brand ring-2 ring-card" style={at} />
        <p className={cn('pointer-events-none absolute z-10 -translate-y-1/2 rounded-lg bg-popover px-2.5 py-1.5 text-[13px] whitespace-nowrap text-muted-foreground shadow-[0_6px_24px_rgba(0,0,0,0.07)] group-hover/chart:hidden dark:border', x(marker) > 50 ? '-ml-3 -translate-x-full' : 'ml-3')} style={at}>
          <span className="font-medium text-foreground tabular-nums">{callout.strong}</span> {callout.text}
        </p>
        {points.map(({ tick, value }, index) => (
          <div key={tick} aria-hidden className="group absolute inset-y-0 -translate-x-1/2" style={{ left: `${x(index)}%`, width: `${100 / points.length}%` }}>
            <span className="absolute inset-y-0 left-1/2 hidden w-px bg-border group-hover:block" />
            <span className="absolute left-1/2 hidden size-2 -translate-1/2 rounded-full bg-foreground ring-2 ring-card group-hover:block" style={{ top: `${y(value)}%` }} />
            <span className={cn('pointer-events-none absolute -top-2 z-10 hidden rounded-lg bg-popover px-2.5 py-1 text-xs whitespace-nowrap text-muted-foreground shadow-[0_6px_24px_rgba(0,0,0,0.07)] group-hover:block dark:border', x(index) < 30 ? 'left-1/2' : x(index) > 70 ? 'right-1/2' : 'left-1/2 -translate-x-1/2')}>
              {tick} <span className="ml-1 font-medium text-foreground tabular-nums">{format(value)}</span>
            </span>
          </div>
        ))}
      </div>
      <div aria-hidden className="relative mt-3 mr-3 ml-9 h-4 text-xs leading-4 text-muted-foreground tabular-nums">
        {points.map(({ tick }, index) => ((points.length - 1 - index) % every === 0) && (
          <span key={tick} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${x(index)}%` }}>{tick}</span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>{points.map(({ tick, value }) => <tr key={tick}><th scope="row">{tick}</th><td>{format(value)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
