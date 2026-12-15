interface Props {
  /** Qué muestra, para lectores de pantalla */
  label:  string;
  bars:   { label: string; value: number }[];
  format: (value: number) => string;
  /** Más baja, para una tarjeta angosta */
  compact?: boolean;
}

/** Barras de una sola serie. Al pasar el cursor o enfocar una, muestra su valor; un valor negativo baja de la línea base. */
export function BarChart({ label, bars, format, compact = false }: Props) {
  const max = Math.max(...bars.map((bar) => bar.value), 0);
  const min = Math.min(...bars.map((bar) => bar.value), 0);
  const span = max - min || 1;
  const base = (-min / span) * 100;
  // Pocas etiquetas en el eje para que no se encimen
  const every = Math.ceil(bars.length / (compact ? 3 : 6));

  return (
    <figure role="group" aria-label={label}>
      <p aria-hidden className="mb-1 text-xs text-muted-foreground tabular-nums">{format(max)}</p>
      <div className={`relative flex border-t ${compact ? 'h-28' : 'h-44'}`}>
        <div aria-hidden className="absolute inset-x-0 h-px bg-border" style={{ bottom: `${base}%` }} />
        {bars.map((bar, index) => {
          const height = (Math.abs(bar.value) / span) * 100;
          const edge = index < bars.length / 3 ? 'left-0' : index > (bars.length * 2) / 3 ? 'right-0' : 'left-1/2 -translate-x-1/2';
          return (
            <div key={bar.label} tabIndex={0} role="img" aria-label={`${bar.label}: ${format(bar.value)}`}
              className="group relative h-full min-w-0 flex-1 rounded-sm outline-none hover:bg-muted/60 focus-visible:bg-muted/60">
              <div className={`absolute inset-x-px mx-auto max-w-10 bg-primary print:[print-color-adjust:exact] ${bar.value < 0 ? 'rounded-b' : 'rounded-t'}`}
                style={{ height: `${height}%`, ...(bar.value < 0 ? { top: `${100 - base}%` } : { bottom: `${base}%` }) }} />
              <div aria-hidden className={`pointer-events-none absolute top-2 z-10 hidden rounded-lg border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus-visible:block ${edge}`}>
                <span className="block text-muted-foreground">{bar.label}</span>
                <span className="font-medium tabular-nums">{format(bar.value)}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div aria-hidden className="mt-1.5 flex text-xs text-muted-foreground">
        {bars.map((bar, index) => (
          <div key={bar.label} className="relative h-4 min-w-0 flex-1">
            {index % every === 0 && <span className={`absolute whitespace-nowrap ${index === 0 ? 'left-0' : index === bars.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>{bar.label}</span>}
          </div>
        ))}
      </div>
    </figure>
  );
}
