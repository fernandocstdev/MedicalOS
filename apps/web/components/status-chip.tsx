import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Qué tanto pide atención: `quiet`, ya está resuelto o puede esperar; `strong`, falta que alguien haga algo;
 * `now`, está pasando en este momento; `danger`, se pasó un plazo legal.
 */
export type StatusTone = 'quiet' | 'strong' | 'now' | 'danger';

export const STATUS_TONES: Record<StatusTone, string> = {
  quiet:  'text-muted-foreground',
  strong: 'text-foreground',
  now:    'text-brand',
  danger: 'text-destructive',
};

/** Estado de cualquier cosa: ícono y texto, sin fondo. El ícono distingue cada estado; el color solo dice si pide atención. */
export function StatusChip({ icon: Icon, tone, className, children }: { icon: LucideIcon; tone: StatusTone; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 align-middle text-xs font-normal whitespace-nowrap tabular-nums', STATUS_TONES[tone], className)}>
      <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />
      {children}
    </span>
  );
}
