import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Qué significa el estado: `neutral`, sin nada pendiente o ya no cuenta; `info`, avanza como se espera; `warning`, falta que
 * alguien haga algo; `success`, terminó bien; `danger`, no se cumplió; `now`, está pasando en este momento.
 */
export type StatusTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'now';

/** Fondo y texto de cada tono. */
export const STATUS_TONES: Record<StatusTone, string> = {
  neutral: 'bg-status-neutral-soft text-status-neutral',
  info:    'bg-status-info-soft text-status-info',
  warning: 'bg-status-warning-soft text-status-warning',
  success: 'bg-status-success-soft text-status-success',
  danger:  'bg-status-danger-soft text-status-danger',
  now:     'bg-brand text-panel',
};

/** Estado de cualquier cosa: ícono y texto sobre el color de su tono. El ícono lo distingue también sin color. */
export function StatusChip({ icon: Icon, tone, className, children }: { icon: LucideIcon; tone: StatusTone; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 align-middle text-xs leading-4.5 font-medium whitespace-nowrap tabular-nums', STATUS_TONES[tone], className)}>
      <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />
      {children}
    </span>
  );
}
