'use client';

import { ArrowUpRightIcon } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { PANEL, PANEL_TITLE, ROUND } from './panel-styles';

export interface TrendView {
  title: string;
  /** Nombre de su botón redondo */
  label: string;
  icon:  ReactNode;
  /** Adónde lleva la flecha mientras se ve */
  link:  { href: string; label: string };
  chart: ReactNode;
}

/** La gráfica del inicio. Con varias vistas, los botones redondos cambian entre ellas. */
export function TrendPanel({ views, className }: { views: TrendView[]; className?: string }) {
  const [shown, setShown] = useState(0);
  const view = views[shown];
  return (
    <section className={cn(PANEL, 'gap-6', className)}>
      <div className="flex items-center justify-between gap-4">
        <h2 className={PANEL_TITLE}>{view.title}</h2>
        <div className="flex gap-1.5">
          {views.length > 1 && views.map(({ label, icon }, index) => (
            <button key={label} type="button" aria-label={label} title={label} aria-pressed={index === shown} onClick={() => setShown(index)}
              className={cn(ROUND, index === shown ? 'text-foreground' : 'text-muted-foreground/70 hover:text-foreground')}>{icon}</button>
          ))}
          <Link href={view.link.href} aria-label={view.link.label} title={view.link.label} className={ROUND}><ArrowUpRightIcon aria-hidden strokeWidth={1.75} /></Link>
        </div>
      </div>
      {view.chart}
    </section>
  );
}
