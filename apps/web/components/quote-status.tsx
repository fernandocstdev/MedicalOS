import { BanIcon, CircleCheckBigIcon, CircleDashedIcon, CircleXIcon, ClockAlertIcon, type LucideIcon } from 'lucide-react';
import { QUOTE_STATUS_LABELS, type QuoteStatus } from '@medicalos/types';
import { StatusChip, type StatusTone } from '@/components/status-chip';

const STYLES: Record<QuoteStatus, { icon: LucideIcon; tone: StatusTone }> = {
  PENDING:   { icon: CircleDashedIcon,   tone: 'warning' },
  EXPIRED:   { icon: ClockAlertIcon,     tone: 'danger' },
  ACCEPTED:  { icon: CircleCheckBigIcon, tone: 'success' },
  REJECTED:  { icon: CircleXIcon,        tone: 'danger' },
  CANCELLED: { icon: BanIcon,            tone: 'neutral' },
};

export function QuoteStatusChip({ status }: { status: QuoteStatus }) {
  return <StatusChip {...STYLES[status]}>{QUOTE_STATUS_LABELS[status]}</StatusChip>;
}
