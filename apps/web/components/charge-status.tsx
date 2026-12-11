import { BanIcon, CircleCheckBigIcon, CircleDashedIcon, CircleDotIcon, type LucideIcon } from 'lucide-react';
import { CHARGE_STATUS_LABELS, type ChargeStatus } from '@medicalos/types';
import { cn } from '@/lib/utils';

const STYLES: Record<ChargeStatus, { icon: LucideIcon; className: string }> = {
  PENDING:   { icon: CircleDashedIcon,   className: 'bg-warning-soft text-warning' },
  PARTIAL:   { icon: CircleDotIcon,      className: 'bg-info-soft text-info' },
  PAID:      { icon: CircleCheckBigIcon, className: 'bg-success-soft text-success' },
  CANCELLED: { icon: BanIcon,            className: 'bg-muted text-muted-foreground' },
};

export function ChargeStatusChip({ status }: { status: ChargeStatus }) {
  const { icon: Icon, className } = STYLES[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />{CHARGE_STATUS_LABELS[status]}
    </span>
  );
}
