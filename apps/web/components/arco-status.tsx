import { CircleCheckBigIcon, CircleDashedIcon, CircleSlashIcon, ClockAlertIcon, ClockIcon, type LucideIcon } from 'lucide-react';
import { ARCO_REQUEST_STATUS_LABELS, type ArcoRequestStatusName } from '@medicalos/types';
import { deadlineOf, type DeadlineTone } from '@/lib/arco';
import { StatusChip, type StatusTone } from '@/components/status-chip';

const STATUS_STYLES: Record<ArcoRequestStatusName, { icon: LucideIcon; tone: StatusTone }> = {
  PENDING:   { icon: CircleDashedIcon,   tone: 'strong' },
  COMPLETED: { icon: CircleCheckBigIcon, tone: 'quiet' },
  DENIED:    { icon: CircleSlashIcon,    tone: 'quiet' },
};

/** Estado de una solicitud ARCO. */
export function ArcoStatusChip({ status, className }: { status: ArcoRequestStatusName; className?: string }) {
  return <StatusChip {...STATUS_STYLES[status]} className={className}>{ARCO_REQUEST_STATUS_LABELS[status]}</StatusChip>;
}

const DEADLINE_STYLES: Record<DeadlineTone, { icon: LucideIcon; tone: StatusTone }> = {
  overdue: { icon: ClockAlertIcon, tone: 'danger' },
  soon:    { icon: ClockAlertIcon, tone: 'strong' },
  ok:      { icon: ClockIcon,      tone: 'quiet' },
};

/** Plazo de una solicitud pendiente: vencida, por vencer o en tiempo. El plazo es legal: vencida va en rojo. */
export function DeadlineChip({ dueOn, today, className }: { dueOn: string; today: string; className?: string }) {
  const { tone, label } = deadlineOf(dueOn, today);
  return <StatusChip {...DEADLINE_STYLES[tone]} className={className}>{label}</StatusChip>;
}
