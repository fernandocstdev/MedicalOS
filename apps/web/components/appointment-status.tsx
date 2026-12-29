import { CircleCheckBigIcon, CircleCheckIcon, CircleDashedIcon, CircleDotIcon, CircleXIcon, ClockIcon, type LucideIcon } from 'lucide-react';
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatusName } from '@medicalos/types';
import { StatusChip, type StatusTone } from '@/components/status-chip';

/** Ícono y tono por estado, y cómo se ve la cita en el calendario (`block`). Ver docs/desarrollo/linea-de-diseno.md (Estados de cita). */
export const APPOINTMENT_STATUS_STYLES: Record<AppointmentStatusName, { icon: LucideIcon; tone: StatusTone; block: string }> = {
  PENDING:     { icon: CircleDashedIcon,   tone: 'neutral',  block: 'border border-dashed border-muted-foreground/70 bg-panel text-status-neutral' },
  CONFIRMED:   { icon: CircleCheckIcon,    tone: 'info',  block: 'bg-status-info-soft text-status-info' },
  WAITING:     { icon: ClockIcon,          tone: 'warning', block: 'bg-status-warning-soft text-status-warning' },
  IN_PROGRESS: { icon: CircleDotIcon,      tone: 'now',    block: 'border-[1.5px] border-brand bg-panel text-brand' },
  COMPLETED:   { icon: CircleCheckBigIcon, tone: 'success',  block: 'bg-status-success-soft text-status-success' },
  CANCELLED:   { icon: CircleXIcon,        tone: 'neutral',  block: 'bg-status-neutral-soft text-status-neutral' },
  NO_SHOW:     { icon: CircleXIcon,        tone: 'danger',  block: 'bg-status-danger-soft text-status-danger' },
};

/** Estado de una cita. */
export function AppointmentStatusChip({ status, className }: { status: AppointmentStatusName; className?: string }) {
  const { icon, tone } = APPOINTMENT_STATUS_STYLES[status];
  return <StatusChip icon={icon} tone={tone} className={className}>{APPOINTMENT_STATUS_LABELS[status]}</StatusChip>;
}
