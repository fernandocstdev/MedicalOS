import { BanIcon, CircleCheckBigIcon, CircleDashedIcon, CircleXIcon, ClockAlertIcon, type LucideIcon } from 'lucide-react';
import { QUOTE_STATUS_LABELS, type QuoteStatus } from '@medicalos/types';
import { cn } from '@/lib/utils';

const STYLES: Record<QuoteStatus, { icon: LucideIcon; className: string }> = {
  PENDING:   { icon: CircleDashedIcon,   className: 'bg-info-soft text-info' },
  EXPIRED:   { icon: ClockAlertIcon,     className: 'bg-warning-soft text-warning' },
  ACCEPTED:  { icon: CircleCheckBigIcon, className: 'bg-success-soft text-success' },
  REJECTED:  { icon: CircleXIcon,        className: 'bg-muted text-muted-foreground' },
  CANCELLED: { icon: BanIcon,            className: 'bg-muted text-muted-foreground' },
};

export function QuoteStatusChip({ status }: { status: QuoteStatus }) {
  const { icon: Icon, className } = STYLES[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />{QUOTE_STATUS_LABELS[status]}
    </span>
  );
}
