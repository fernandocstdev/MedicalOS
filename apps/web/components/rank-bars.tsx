import type { ReactNode } from 'react';

interface Item { key: string; label: ReactNode; /** Junto al nombre, más tenue */ note?: string; value: number; /** La cifra como se lee */ text: string }

/** Cuántas se ven de entrada; las demás se despliegan. */
const SHOWN = 8;

/** Cifras de un mismo total, cada una con su barra contra la mayor. */
export function RankBars({ items, all }: { items: Item[]; /** Sin desplegable: van en su propio orden, como las horas */ all?: boolean }) {
  if (items.length === 0) return <p className="text-muted-foreground">Sin datos en el periodo.</p>;
  const max = Math.max(...items.map(({ value }) => value), 0) || 1;
  const list = (rows: Item[]) => (
    <ul>
      {rows.map(({ key, label, note, value, text }) => (
        <li key={key} className="break-inside-avoid py-1.75">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 wrap-anywhere">{label}{note && <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{note}</span>}</span>
            <span className="shrink-0 tabular-nums">{text}</span>
          </div>
          <div aria-hidden className="mt-1.25 h-1 rounded-full bg-secondary print:[print-color-adjust:exact]">
            <div className="h-1 rounded-full bg-primary print:[print-color-adjust:exact]" style={{ width: `${(Math.max(value, 0) / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
  const rest = all ? [] : items.slice(SHOWN);
  return (
    <>
      {list(all ? items : items.slice(0, SHOWN))}
      {rest.length > 0 && (
        // Al imprimir salen todas, aunque no se hayan desplegado
        <details className="print:[&::details-content]:[content-visibility:visible]">
          <summary className="w-fit cursor-pointer rounded-sm py-1 text-xs text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:py-2 print:hidden">Las demás ({rest.length})</summary>
          {list(rest)}
        </details>
      )}
    </>
  );
}
