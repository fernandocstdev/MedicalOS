import Link from 'next/link';
import type { ReactNode } from 'react';

export interface Figure { label: string; value: string; hint: ReactNode; href?: string }

/** Hasta cuatro cifras, separadas por una línea. Con `href`, llevan al detalle. */
export function Figures({ items }: { items: Figure[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-5 md:grid-cols-4">
      {items.map(({ label, value, hint, href }) => (
        <div key={label} className="group relative min-w-0 md:not-first:border-l md:not-first:pl-5">
          <dt className="text-xs text-muted-foreground">
            {href ? <Link href={href} className="rounded-sm outline-none after:absolute after:inset-0 group-hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{label}</Link> : label}
          </dt>
          <dd className="mt-0.5">
            <span className="block text-2xl font-semibold tracking-[-0.02em] tabular-nums wrap-anywhere">{value}</span>
            <span className="block text-xs text-muted-foreground">{hint}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
