import { CircleCheckBigIcon, CircleCheckIcon, CircleDashedIcon, CircleDotIcon, CircleXIcon, ClockIcon, type LucideIcon } from 'lucide-react';
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatusName } from '@medicalos/types';
import { StatusChip, type StatusTone } from '@/components/status-chip';

/** Ícono y tono por estado, y cómo se ve la cita en el calendario (`block`). Ver docs/desarrollo/linea-de-diseno.md (Estados de cita). */
export const APPOINTMENT_STATUS_STYLES: Record<AppointmentStatusName, { icon: LucideIcon; tone: StatusTone; block: string }> = {
  PENDING:     { icon: CircleDashedIcon,   tone: 'quiet',  block: 'border border-dashed border-muted-foreground/70 bg-panel' },
  CONFIRMED:   { icon: CircleCheckIcon,    tone: 'quiet',  block: 'bg-sidebar-accent' },
  WAITING:     { icon: ClockIcon,          tone: 'strong', block: 'bg-sidebar-accent' },
  IN_PROGRESS: { icon: CircleDotIcon,      tone: 'now',    block: 'border-[1.5px] border-brand bg-panel text-brand' },
  COMPLETED:   { icon: CircleCheckBigIcon, tone: 'quiet',  block: 'bg-muted text-muted-foreground' },
  CANCELLED:   { icon: CircleXIcon,        tone: 'quiet',  block: 'bg-muted text-muted-foreground' },
  NO_SHOW:     { icon: CircleXIcon,        tone: 'quiet',  block: 'bg-muted text-muted-foreground' },
};

/** Estado de una cita. */
export function AppointmentStatusChip({ status, className }: { status: AppointmentStatusName; className?: string }) {
  const { icon, tone } = APPOINTMENT_STATUS_STYLES[status];
  return <StatusChip icon={icon} tone={tone} className={className}>{APPOINTMENT_STATUS_LABELS[status]}</StatusChip>;
}
