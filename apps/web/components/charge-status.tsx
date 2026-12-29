import { BanIcon, CircleCheckBigIcon, CircleDashedIcon, CircleDotIcon, type LucideIcon } from 'lucide-react';
import { CHARGE_STATUS_LABELS, type ChargeStatus } from '@medicalos/types';
import { StatusChip, type StatusTone } from '@/components/status-chip';

const STYLES: Record<ChargeStatus, { icon: LucideIcon; tone: StatusTone }> = {
  PENDING:   { icon: CircleDashedIcon,   tone: 'warning' },
  PARTIAL:   { icon: CircleDotIcon,      tone: 'info' },
  PAID:      { icon: CircleCheckBigIcon, tone: 'success' },
  CANCELLED: { icon: BanIcon,            tone: 'neutral' },
};

export function ChargeStatusChip({ status }: { status: ChargeStatus }) {
  return <StatusChip {...STYLES[status]}>{CHARGE_STATUS_LABELS[status]}</StatusChip>;
}
