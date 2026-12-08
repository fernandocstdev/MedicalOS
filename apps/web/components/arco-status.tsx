import { CircleCheckBigIcon, CircleDashedIcon, CircleSlashIcon, ClockAlertIcon, ClockIcon, type LucideIcon } from 'lucide-react';
import { ARCO_REQUEST_STATUS_LABELS, type ArcoRequestStatusName } from '@medicalos/types';
import { deadlineOf, type DeadlineTone } from '@/lib/arco';
import { cn } from '@/lib/utils';

const CHIP = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap';

const STATUS_STYLES: Record<ArcoRequestStatusName, { icon: LucideIcon; chip: string }> = {
  PENDING:   { icon: CircleDashedIcon,   chip: 'bg-muted text-muted-foreground' },
  COMPLETED: { icon: CircleCheckBigIcon, chip: 'bg-success-soft text-success' },
  DENIED:    { icon: CircleSlashIcon,    chip: 'bg-muted text-muted-foreground' },
};

/** Estado de una solicitud ARCO: ícono + texto, nunca solo color. */
export function ArcoStatusChip({ status, className }: { status: ArcoRequestStatusName; className?: string }) {
  const { icon: Icon, chip } = STATUS_STYLES[status];
  return (
    <span className={cn(CHIP, chip, className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {ARCO_REQUEST_STATUS_LABELS[status]}
    </span>
  );
}

const DEADLINE_STYLES: Record<DeadlineTone, { icon: LucideIcon; chip: string }> = {
  overdue: { icon: ClockAlertIcon, chip: 'bg-destructive-soft text-destructive' },
  soon:    { icon: ClockAlertIcon, chip: 'bg-warning-soft text-warning' },
  ok:      { icon: ClockIcon,      chip: 'bg-muted text-muted-foreground' },
};

/** Plazo de una solicitud pendiente: vencida (rojo), por vencer (ámbar) o en tiempo. */
export function DeadlineChip({ dueOn, today, className }: { dueOn: string; today: string; className?: string }) {
  const { tone, label } = deadlineOf(dueOn, today);
  const { icon: Icon, chip } = DEADLINE_STYLES[tone];
  return (
    <span className={cn(CHIP, chip, className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {label}
    </span>
  );
}
