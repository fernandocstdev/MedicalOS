import { CircleCheckBigIcon, CircleCheckIcon, CircleDashedIcon, CircleDotIcon, CircleXIcon, ClockIcon, type LucideIcon } from 'lucide-react';
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatusName } from '@medicalos/types';
import { cn } from '@/lib/utils';

/** Color e ícono por estado, según docs/desarrollo/linea-de-diseno.md (Estados de cita). */
export const APPOINTMENT_STATUS_STYLES: Record<AppointmentStatusName, { icon: LucideIcon; chip: string; block: string }> = {
  PENDING:     { icon: CircleDashedIcon,   chip: 'bg-muted text-muted-foreground',          block: 'border-border bg-card' },
  CONFIRMED:   { icon: CircleCheckIcon,    chip: 'bg-info-soft text-info',                  block: 'border-info/30 bg-info-soft' },
  WAITING:     { icon: ClockIcon,          chip: 'bg-warning-soft text-warning',            block: 'border-warning/40 bg-warning-soft' },
  IN_PROGRESS: { icon: CircleDotIcon,      chip: 'bg-info-soft text-info',                  block: 'border-info bg-info-soft' },
  COMPLETED:   { icon: CircleCheckBigIcon, chip: 'bg-success-soft text-success',            block: 'border-success/30 bg-success-soft' },
  CANCELLED:   { icon: CircleXIcon,        chip: 'bg-destructive-soft text-destructive',    block: 'border-destructive/30 bg-destructive-soft' },
  NO_SHOW:     { icon: CircleXIcon,        chip: 'bg-destructive-soft text-destructive',    block: 'border-destructive/30 bg-destructive-soft' },
};

/** Chip de estado de una cita: ícono + texto + color, nunca solo color. */
export function AppointmentStatusChip({ status, className }: { status: AppointmentStatusName; className?: string }) {
  const { icon: Icon, chip } = APPOINTMENT_STATUS_STYLES[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', chip, className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {APPOINTMENT_STATUS_LABELS[status]}
    </span>
  );
}
