import { CircleCheckBigIcon, CircleCheckIcon, CircleDashedIcon, CircleDotIcon, CircleXIcon, ClockIcon, type LucideIcon } from 'lucide-react';
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatusName } from '@medicalos/types';
import { cn } from '@/lib/utils';

/** Color e ícono por estado (`chip`: etiqueta; `block`: la cita en el calendario), según docs/desarrollo/linea-de-diseno.md (Estados de cita). */
export const APPOINTMENT_STATUS_STYLES: Record<AppointmentStatusName, { icon: LucideIcon; chip: string; block: string }> = {
  PENDING:     { icon: CircleDashedIcon,   chip: 'bg-muted text-muted-foreground',          block: 'border-x-border border-y-foreground/45 bg-card text-foreground' },
  CONFIRMED:   { icon: CircleCheckIcon,    chip: 'bg-info-soft text-info',                  block: 'border-y-info/60 bg-info-soft/50 text-info' },
  WAITING:     { icon: ClockIcon,          chip: 'bg-warning-soft text-warning',            block: 'border-y-warning/70 bg-warning-soft/70 text-warning' },
  IN_PROGRESS: { icon: CircleDotIcon,      chip: 'bg-info-soft text-info',                  block: 'border-y-info bg-info-soft text-info' },
  COMPLETED:   { icon: CircleCheckBigIcon, chip: 'bg-success-soft text-success',            block: 'border-y-success/60 bg-success-soft/60 text-success' },
  CANCELLED:   { icon: CircleXIcon,        chip: 'bg-destructive-soft text-destructive',    block: 'border-y-destructive/60 bg-destructive-soft/60 text-destructive' },
  NO_SHOW:     { icon: CircleXIcon,        chip: 'bg-destructive-soft text-destructive',    block: 'border-y-destructive/60 bg-destructive-soft/60 text-destructive' },
};

/** Chip de estado de una cita: ícono + texto + color, nunca solo color. */
export function AppointmentStatusChip({ status, className }: { status: AppointmentStatusName; className?: string }) {
  const { icon: Icon, chip } = APPOINTMENT_STATUS_STYLES[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', chip, className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {APPOINTMENT_STATUS_LABELS[status]}
    </span>
  );
}
