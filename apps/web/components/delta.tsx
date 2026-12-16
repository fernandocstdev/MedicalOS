import { MinusIcon, TrendingDownIcon, TrendingUpIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  current:  number;
  previous: number;
  /** Contra qué se compara: `vs. 28 días antes` */
  against:  string;
  /** `points`: la diferencia de dos porcentajes */
  unit?:    'percent' | 'points';
  /** Si bajar es lo bueno (cancelaciones) */
  lowerIsBetter?: boolean;
}

/** Cambio contra un periodo anterior: flecha, cifra y contra qué. Sin periodo anterior no hay con qué comparar y lo dice. */
export function Delta({ current, previous, against, unit = 'percent', lowerIsBetter = false }: Props) {
  if (unit === 'percent' && previous <= 0) return <span className="text-[13px] text-muted-foreground">Sin datos previos</span>;
  const change = Math.round(unit === 'points' ? current - previous : ((current - previous) / previous) * 100);
  const Icon = change === 0 ? MinusIcon : change > 0 ? TrendingUpIcon : TrendingDownIcon;
  const tone = change === 0 ? 'text-muted-foreground' : (change > 0) !== lowerIsBetter ? 'text-success' : 'text-destructive';
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
      <span className={cn('inline-flex items-center gap-1 font-medium tabular-nums', tone)}>
        <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
        {change > 0 && '+'}{change.toLocaleString('es-MX')}{unit === 'points' ? ' pts' : ' %'}
      </span>
      {against}
    </span>
  );
}
