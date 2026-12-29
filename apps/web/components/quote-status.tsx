import { BanIcon, CircleCheckBigIcon, CircleDashedIcon, CircleXIcon, ClockAlertIcon, type LucideIcon } from 'lucide-react';
import { QUOTE_STATUS_LABELS, type QuoteStatus } from '@medicalos/types';
import { StatusChip, type StatusTone } from '@/components/status-chip';

const STYLES: Record<QuoteStatus, { icon: LucideIcon; tone: StatusTone }> = {
  PENDING:   { icon: CircleDashedIcon,   tone: 'strong' },
  EXPIRED:   { icon: ClockAlertIcon,     tone: 'strong' },
  ACCEPTED:  { icon: CircleCheckBigIcon, tone: 'quiet' },
  REJECTED:  { icon: CircleXIcon,        tone: 'quiet' },
  CANCELLED: { icon: BanIcon,            tone: 'quiet' },
};

export function QuoteStatusChip({ status }: { status: QuoteStatus }) {
  return <StatusChip {...STYLES[status]}>{QUOTE_STATUS_LABELS[status]}</StatusChip>;
}
